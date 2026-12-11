import "dotenv/config";
import { neon } from "@neondatabase/serverless";
import { createClient } from "@supabase/supabase-js";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

type Tables = {
 customers: any[]; rewards: any[]; stamp_events: any[];
 staff_members: any[]; visit_codes: any[]; files: any[];
};
const tableNames = ["customers","rewards","stamp_events","staff_members","visit_codes","files"] as const;
const countOf = (tables: Tables) => Object.fromEntries(tableNames.map(name => [name,tables[name].length]));
const apply = process.argv.includes("--apply");

async function main() {
 const neonUrl = process.env.NEON_DATABASE_URL;
 const supabaseUrl = process.env.SUPABASE_URL;
 const secretKey = process.env.SUPABASE_SECRET_KEY;
 if (!neonUrl || !supabaseUrl || !secretKey) {
  throw new Error("Configura NEON_DATABASE_URL, SUPABASE_URL y SUPABASE_SECRET_KEY en el entorno local. No los guardes en GitHub.");
 }

 // Export first: this is the rollback/backup artifact and Neon is read-only throughout this script.
 const source = neon(neonUrl);
 const tables: Tables = {
  customers: await source`select * from customers order by id`,
  rewards: await source`select * from rewards order by id`,
  stamp_events: await source`select * from stamp_events order by id`,
  staff_members: await source`select email, user_id, name, role, created_at from staff_members order by email`,
  visit_codes: await source`select * from visit_codes order by created_at, token`,
  files: await source`select * from files order by id`,
 };
 const counts = countOf(tables);
 const backupDir = resolve(process.cwd(),"migration-backups");
 await mkdir(backupDir,{recursive:true});
 const stamp = new Date().toISOString().replace(/[:.]/g,"-");
 const backupPath = resolve(backupDir,`kei-lea-neon-${stamp}.json`);
 await writeFile(backupPath,JSON.stringify({exportedAt:new Date().toISOString(),source:"Neon",counts,tables},null,2),{flag:"wx"});
 const backup = JSON.parse(await readFile(backupPath,"utf8"));
 if (JSON.stringify(countOf(backup.tables)) !== JSON.stringify(counts)) throw new Error("La verificación del respaldo local no coincide.");

 const db:any = createClient(supabaseUrl,secretKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const targetCounts:Record<string,number> = {};
 for (const name of [...tableNames,"account_links"] as const) {
  const {count,error}=await db.from(name).select("*",{count:"exact",head:true});
  if(error) throw error;
  targetCounts[name]=count??0;
 }
 if(Object.values(targetCounts).some(n=>n!==0)) {
  throw new Error(`El destino no está vacío (${JSON.stringify(targetCounts)}). Se detuvo sin escribir datos.`);
 }
 const payloadBytes = Buffer.byteLength(JSON.stringify(tables));
 if(payloadBytes>4_000_000) throw new Error("El respaldo supera 4 MB. Se requiere importar por lotes con conexión directa a PostgreSQL; no se intentará una llamada RPC grande.");

 const {data:buckets,error:bucketError}=await db.storage.listBuckets();
 if(bucketError) throw bucketError;
 if(!(buckets??[]).some((b:any)=>b.name==="kei-lea-rewards")) throw new Error("No existe el bucket privado kei-lea-rewards en Supabase.");

 console.log("Respaldo creado y verificado:",backupPath);
 console.log("Registros encontrados:",counts);
 console.log("Destino vacío verificado. Tamaño JSON:",payloadBytes,"bytes.");
 if(!apply) {
  console.log("Simulación terminada. No se importó nada. Para ejecutar después de revisar el respaldo, vuelve a correr con --apply.");
  return;
 }

 const files = tables.files;
 const uploaded:string[]=[];
 let dbImported=false;
 try {
  if(files.length) {
   const account=process.env.R2_ACCOUNT_ID, access=process.env.R2_ACCESS_KEY_ID;
   const secret=process.env.R2_SECRET_ACCESS_KEY, bucket=process.env.R2_BUCKET_NAME;
   if(!account||!access||!secret||!bucket) throw new Error("Hay archivos históricos. Para conservarlos, configura R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY y R2_BUCKET_NAME antes de aplicar.");
   const r2=new S3Client({region:"auto",endpoint:`https://${account}.r2.cloudflarestorage.com`,credentials:{accessKeyId:access,secretAccessKey:secret}});
   for(const file of files) {
    const object=await r2.send(new GetObjectCommand({Bucket:bucket,Key:`files/${file.key}`}));
    if(!object.Body) throw new Error(`No se encontró el objeto R2 files/${file.key}`);
    const bytes=await object.Body.transformToByteArray();
    if(Number(file.byte_size)!==bytes.byteLength) throw new Error(`El tamaño de files/${file.key} no coincide con sus metadatos.`);
    const {error}=await db.storage.from("kei-lea-rewards").upload(file.key,bytes,{contentType:file.content_type,upsert:true});
    if(error) throw error;
    uploaded.push(file.key);
   }
  }

  const {data:imported,error:importError}=await db.rpc("kei_import_historical_data",{
   p_customers:tables.customers,p_rewards:tables.rewards,p_stamp_events:tables.stamp_events,
   p_staff_members:tables.staff_members,p_visit_codes:tables.visit_codes,p_files:tables.files,
  });
  if(importError) throw importError;
  dbImported=true;
  for(const name of tableNames) {
   if(Number(imported?.[name])!==counts[name]) throw new Error(`El conteo importado de ${name} no coincide con el respaldo.`);
  }

  const sourceBalances=new Map<string,number>();
  for(const event of tables.stamp_events) sourceBalances.set(event.customer_id,(sourceBalances.get(event.customer_id)??0)+Number(event.amount));
  const ids=tables.customers.map(row=>row.id);
  for(let i=0;i<ids.length;i+=200) {
   const {data,error}=await db.rpc("kei_customer_summaries",{p_customer_ids:ids.slice(i,i+200)});
   if(error) throw error;
   const actual=new Map<string,number>((data??[]).map((row:any)=>[row.customer_id,Number(row.balance)]));
   for(const id of ids.slice(i,i+200)) {
    if((actual.get(id)??0)!==(sourceBalances.get(id)??0)) throw new Error(`El saldo importado no coincide para el cliente ${id}. Conserva el respaldo y no hagas el corte.`);
   }
  }
  console.log("Migración histórica importada y verificada:",imported);
  console.log("Los IDs históricos se conservaron. Las contraseñas no se migran: clientes y personal deberán usar Supabase Auth.");
 } catch(error) {
  if(uploaded.length && !dbImported) {
   const {error:cleanupError}=await db.storage.from("kei-lea-rewards").remove(uploaded);
   if(cleanupError) console.error("No se pudieron limpiar todos los objetos subidos:",cleanupError.message);
  }
  throw error;
 }
}
main().catch(error=>{console.error("Migración detenida:",error instanceof Error?error.message:error);process.exitCode=1;});
