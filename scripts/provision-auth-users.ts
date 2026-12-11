import "dotenv/config";
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const apply=process.argv.includes("--apply");
async function main(){
 const url=process.env.SUPABASE_URL, secret=process.env.SUPABASE_SECRET_KEY;
 if(!url||!secret) throw new Error("Configura SUPABASE_URL y SUPABASE_SECRET_KEY localmente.");
 const db:any=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const [{data:customers,error:customerError},{data:staff,error:staffError}]=await Promise.all([
  db.from("customers").select("email,name"),
  db.from("staff_members").select("email,name"),
 ]);
 if(customerError) throw customerError;
 if(staffError) throw staffError;
 const byEmail=new Map<string,string|null>();
 const customerCounts=new Map<string,number>();
 for(const row of customers??[]){
  const email=String(row.email??"").trim().toLowerCase();
  if(!email) continue;
  customerCounts.set(email,(customerCounts.get(email)??0)+1);
  if(!byEmail.has(email)) byEmail.set(email,row.name??null);
 }
 for(const row of staff??[]){
  const email=String(row.email??"").trim().toLowerCase();
  if(email&&!byEmail.has(email)) byEmail.set(email,row.name??null);
 }
 const duplicates=[...customerCounts].filter(([,count])=>count>1).map(([email])=>email);
 for(const email of duplicates) if(!(staff??[]).some((row:any)=>String(row.email??"").trim().toLowerCase()===email)) byEmail.delete(email);

 const existing=new Set<string>();
 for(let page=1;;page++){
  const {data,error}=await db.auth.admin.listUsers({page,perPage:1000});
  if(error) throw error;
  for(const user of data.users??[]) if(user.email) existing.add(user.email.toLowerCase());
  if((data.users??[]).length<1000) break;
 }
 const pending=[...byEmail.entries()].filter(([email])=>!existing.has(email));
 console.log("Cuentas candidatas:",byEmail.size,"ya existentes:",existing.size,"por crear:",pending.length);
 if(duplicates.length) console.log("Correos asociados a varias tarjetas; requieren revisión manual:",duplicates.length);
 if(!apply){console.log("Simulación: no se crearon usuarios. Ejecuta npm run provision:auth -- --apply después de importar y verificar los datos.");return;}

 let created=0;
 for(const [email,name] of pending){
  const {error}=await db.auth.admin.createUser({
   email,
   password:randomBytes(48).toString("base64url"),
   email_confirm:true,
   ...(name?{user_metadata:{full_name:name}}:{}),
  });
  if(error) throw new Error(`No se pudo provisionar ${email}: ${error.message}`);
  created++;
 }
 console.log("Cuentas Supabase creadas:",created);
 console.log("No se enviaron correos ni se guardaron contraseñas. Cada persona debe usar 'Olvidé mi contraseña' en la app para recibir su enlace.");
}
main().catch(error=>{console.error("Provisionamiento detenido:",error instanceof Error?error.message:error);process.exitCode=1;});
