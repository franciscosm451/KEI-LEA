import React,{useEffect,useRef,useState} from "react";
import { apiFetch } from "../../../shared/api";
import { PrivateImage } from "../../../shared/PrivateImage";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentUser,getAccountStatus,onAuthChange,setNewPassword,signInWithPhone,signOut,registerWithPhone } from "../../../shared/auth-client";
import type { User } from "@supabase/supabase-js";

export function ProfileMenu({variant="avatar",avatarKey=null}:{variant?:"avatar";avatarKey?:string|null}){
 const qc=useQueryClient();
 const [user,setUser]=useState<User|null>(null);
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<"login"|"signup"|"password">("login");
 const [phone,setPhone]=useState("");
 const [fullName,setFullName]=useState("");
 const [nickname,setNickname]=useState("");
 const [password,setPassword]=useState("");
 const [confirmPassword,setConfirmPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [cropFile,setCropFile]=useState<File|null>(null);
 const [cropUrl,setCropUrl]=useState("");
 const [zoom,setZoom]=useState(1);
 const [offsetX,setOffsetX]=useState(0);
 const [offsetY,setOffsetY]=useState(0);
 const [cropDimensions,setCropDimensions]=useState({width:0,height:0});
 const fileRef=useRef<HTMLInputElement>(null);
 const dragRef=useRef<{x:number;y:number;offsetX:number;offsetY:number}|null>(null);
 useEffect(()=>{
  let active=true;
  const inspect=async(u:User|null)=>{
   if(!active)return;
   setUser(u);
   if(u){
    try{
     const status=await getAccountStatus();
     if(active&&status.passwordResetRequired){setMode("password");setOpen(true);setMessage("Caja te proporcionó una contraseña temporal. Crea una nueva para continuar.");}
    }catch{}
   }
  };
  getCurrentUser().then(inspect).catch(()=>{});
  const unsubscribe=onAuthChange((_event,session)=>{void inspect(session?.user??null)});
  return()=>{active=false;unsubscribe()};
 },[]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");setMessage("");
  try{
   if(mode!=="login"&&password!==confirmPassword)throw new Error("Las contraseñas no coinciden.");
   if(mode==="login"){
    await signInWithPhone(phone,password);
    const current=await getCurrentUser();
    setUser(current);
    const status=await getAccountStatus();
    if(status.passwordResetRequired){
     setMode("password");
     setMessage("Caja te proporcionó una contraseña temporal. Crea una nueva para continuar.");
    }else{
     await qc.invalidateQueries();setOpen(false);setPassword("");setConfirmPassword("");
    }
   }else if(mode==="signup"){
    await registerWithPhone(phone,password,fullName,nickname);
    setUser(await getCurrentUser());await qc.invalidateQueries();setOpen(false);setPassword("");
   }else{
    await setNewPassword(password);
    setUser(await getCurrentUser());await qc.invalidateQueries();setOpen(false);setMode("login");setPassword("");
    setMessage("");
   }
  }catch(err){setError(err instanceof Error?err.message:"No se pudo completar la operación.")}
  finally{setBusy(false)}
 }
 async function logout(){setBusy(true);try{await signOut();setUser(null);await qc.invalidateQueries();setOpen(false)}catch(err){setError(err instanceof Error?err.message:"No se pudo cerrar sesión")}finally{setBusy(false)}}

 async function uploadAvatar(event:React.ChangeEvent<HTMLInputElement>){
  const file=event.target.files?.[0];event.target.value="";
  if(!file)return;
  if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)){setError("Usa una imagen JPG, PNG, WEBP o GIF.");return;}
  if(file.size>5*1024*1024){setError("La foto debe pesar menos de 5 MB.");return;}
  if(cropUrl)URL.revokeObjectURL(cropUrl);
  setCropFile(file);setCropUrl(URL.createObjectURL(file));setZoom(1);setOffsetX(0);setOffsetY(0);setCropDimensions({width:0,height:0});setError("");setMessage("");
 }
 async function saveCroppedAvatar(){
  if(!cropFile)return;
  setBusy(true);setError("");setMessage("");
  try{
   const image=await createImageBitmap(cropFile);
   const scale=Math.max(640/image.width,640/image.height)*zoom;
   const drawWidth=image.width*scale,drawHeight=image.height*scale;
   const maxX=Math.max(0,(drawWidth-640)/2),maxY=Math.max(0,(drawHeight-640)/2);
   const dx=(640-drawWidth)/2-offsetX*maxX,dy=(640-drawHeight)/2-offsetY*maxY;
   const canvas=document.createElement("canvas");canvas.width=640;canvas.height=640;
   const ctx=canvas.getContext("2d");if(!ctx)throw new Error("No se pudo preparar la imagen.");
   ctx.drawImage(image,dx,dy,drawWidth,drawHeight);image.close();
   const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("No se pudo procesar la foto.")),"image/jpeg",.9));
   const response=await apiFetch("/app-api/profile/avatar",{method:"POST",headers:{"Content-Type":"image/jpeg","X-File-Name":encodeURIComponent("foto-perfil.jpg")},body:blob});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"No se pudo subir la foto.");
   await qc.invalidateQueries({queryKey:["card"]});
   setMessage("Tu foto de perfil se actualizó.");setCropFile(null);URL.revokeObjectURL(cropUrl);setCropUrl("");
  }catch(err){setError(err instanceof Error?err.message:"No se pudo subir la foto.");}
  finally{setBusy(false);}
 }
 async function removeAvatar(){
  setBusy(true);setError("");setMessage("");
  try{
   const response=await apiFetch("/app-api/profile/avatar",{method:"DELETE"});
   const data=await response.json().catch(()=>({}));
   if(!response.ok)throw new Error(data.error||"No se pudo quitar la foto.");
   await qc.invalidateQueries({queryKey:["card"]});
   setMessage("Foto de perfil eliminada.");
  }catch(err){setError(err instanceof Error?err.message:"No se pudo quitar la foto.");}
  finally{setBusy(false);}
 }

 const label=(user?.phone?.[0]??user?.email?.[0]??"↗").toUpperCase();
 return <div className="relative">
  <button type="button" aria-label={user?.phone??user?.email??"Iniciar sesión"} onClick={()=>{setError("");setMessage("");setOpen(v=>!v)}} className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-surface text-base font-semibold text-primary shadow-md">{user&&avatarKey?<PrivateImage imageKey={avatarKey} alt="Foto de perfil" className="size-full object-cover"/>:label}</button>
  {open&&<div className="absolute right-0 z-50 mt-2 w-[min(88vw,20rem)] rounded-2xl border border-border bg-surface p-4 text-left text-primary shadow-xl">
   <div className="mb-3 flex items-center justify-between"><strong className="text-sm">{user?"Tu cuenta":"Mi cuenta"}</strong><button type="button" onClick={()=>setOpen(false)} className="text-secondary">✕</button></div>
   {user&&mode!=="password"?<><p className="mb-3 break-all text-sm text-secondary">{user.phone??user.email}</p>
    <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={uploadAvatar}/>
    <div className="mb-3 flex gap-2">
     <button type="button" onClick={()=>fileRef.current?.click()} disabled={busy} className="flex-1 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{avatarKey?"Cambiar foto":"Subir foto"}</button>
     {avatarKey&&<button type="button" onClick={removeAvatar} disabled={busy} className="rounded-xl border border-border px-3 py-2 text-xs font-medium disabled:opacity-50">Quitar</button>}
    </div>
    {cropFile&&<div className="mb-3 space-y-3 rounded-xl border border-border bg-inset p-3">
     <p className="text-xs font-semibold">Ajusta tu foto</p>
     <div className="relative mx-auto size-44 touch-none cursor-grab overflow-hidden rounded-full border-4 border-white bg-black shadow-md active:cursor-grabbing" aria-label="Área de recorte de foto" onPointerDown={e=>{if(!cropDimensions.width)return;e.currentTarget.setPointerCapture(e.pointerId);dragRef.current={x:e.clientX,y:e.clientY,offsetX,offsetY}}} onPointerMove={e=>{const start=dragRef.current;if(!start||!cropDimensions.width)return;const scale=Math.max(176/cropDimensions.width,176/cropDimensions.height)*zoom;const maxX=Math.max(1,(cropDimensions.width*scale-176)/2),maxY=Math.max(1,(cropDimensions.height*scale-176)/2);setOffsetX(Math.max(-1,Math.min(1,start.offsetX-(e.clientX-start.x)/maxX)));setOffsetY(Math.max(-1,Math.min(1,start.offsetY-(e.clientY-start.y)/maxY)))}} onPointerUp={()=>{dragRef.current=null}} onPointerCancel={()=>{dragRef.current=null}}>
      {(()=>{const scale=cropDimensions.width?Math.max(176/cropDimensions.width,176/cropDimensions.height)*zoom:1;const w=cropDimensions.width?cropDimensions.width*scale:176,h=cropDimensions.height?cropDimensions.height*scale:176;return <img src={cropUrl} alt="Vista previa del recorte" onLoad={e=>{const el=e.currentTarget;if(!cropDimensions.width)setCropDimensions({width:el.naturalWidth,height:el.naturalHeight})}} draggable={false} className="absolute max-w-none select-none" style={{width:w,height:h,left:`calc(50% - ${w/2}px - ${offsetX*Math.max(0,(w-176)/2)}px)`,top:`calc(50% - ${h/2}px - ${offsetY*Math.max(0,(h-176)/2)}px)`}}/>})()}
     </div>
     <label className="block text-xs">Zoom <input aria-label="Zoom de foto" type="range" min="1" max="3" step=".05" value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="mt-1 w-full"/></label>
     <label className="block text-xs">Horizontal <input aria-label="Posición horizontal" type="range" min="-1" max="1" step=".05" value={offsetX} onChange={e=>setOffsetX(Number(e.target.value))} className="mt-1 w-full"/></label>
     <label className="block text-xs">Vertical <input aria-label="Posición vertical" type="range" min="-1" max="1" step=".05" value={offsetY} onChange={e=>setOffsetY(Number(e.target.value))} className="mt-1 w-full"/></label>
     <div className="flex gap-2"><button type="button" onClick={()=>{setCropFile(null);URL.revokeObjectURL(cropUrl);setCropUrl("")}} className="flex-1 rounded-lg border border-border px-2 py-2 text-xs">Cancelar</button><button type="button" disabled={busy} onClick={saveCroppedAvatar} className="flex-1 rounded-lg bg-primary px-2 py-2 text-xs font-semibold text-white">{busy?"Guardando…":"Guardar foto"}</button></div>
    </div>}
    {error&&<p role="alert" className="mb-2 text-xs text-red-700">{error}</p>}{message&&<p className="mb-2 text-xs text-emerald-700">{message}</p>}
    <button type="button" onClick={logout} disabled={busy} className="w-full rounded-xl border border-border px-3 py-2 text-sm font-medium disabled:opacity-50">{busy?"Cerrando…":"Cerrar sesión"}</button></>
   :<form onSubmit={submit} className="space-y-3">
    <p className="text-xs text-secondary">{mode==="login"?"Inicia sesión con tu celular y contraseña.":mode==="signup"?"Crea tu cuenta de KEIKEN con tus datos.":"Caja te proporcionó una contraseña temporal. Crea una contraseña distinta para continuar."}</p>
    {mode==="signup"&&<>
     <label className="block text-xs font-medium text-secondary">Nombre completo<input type="text" required autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} maxLength={120} className="mt-1 w-full rounded-xl border border-border bg-[#242424] px-3 py-2.5 text-sm text-white caret-white placeholder:text-white/50 focus:border-white/60 focus:outline-none focus:ring-2 focus:ring-white/20"/></label>
     <label className="block text-xs font-medium text-secondary">Nickname personalizado<input type="text" required autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} minLength={3} maxLength={24} pattern="[A-Za-z0-9_-]+" placeholder="Ej. KadoFan_24" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>
    </>}
    {mode!=="password"&&<label className="block text-xs font-medium text-secondary">Número de celular<input type="tel" required autoComplete="tel" inputMode="tel" value={phone} onChange={e=>setPhone(e.target.value)} placeholder="10 dígitos" className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>}
    <label className="block text-xs font-medium text-secondary">{mode==="password"?"Nueva contraseña":"Contraseña"}<input type="password" required minLength={8} maxLength={72} autoComplete={mode==="login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>
    {mode!=="login"&&<label className="block text-xs font-medium text-secondary">Confirmar contraseña<input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>}
    {mode==="signup"&&<p className="text-[11px] leading-relaxed text-secondary">No enviaremos SMS ni correo. Tu número no se verifica automáticamente; si pierdes el acceso, el personal podrá ayudarte en Caja después de comprobar tu identidad.</p>}
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}{message&&<p className="text-xs text-emerald-700">{message}</p>}
    <button disabled={busy} className="w-full rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy?"Procesando…":mode==="login"?"Iniciar sesión":mode==="signup"?"Crear cuenta":"Guardar contraseña"}</button>
    {mode==="login"?<><button type="button" onClick={()=>{setMode("signup");setError("");setMessage("")}} className="w-full text-xs text-secondary underline">Crear una cuenta nueva</button><p className="text-center text-xs text-secondary">¿Olvidaste tu contraseña? Acude a KEIKEN Kado para recibir ayuda en Caja.</p></>:mode==="signup"?<button type="button" onClick={()=>{setMode("login");setError("");setMessage("")}} className="w-full text-xs text-secondary underline">Ya tengo una cuenta</button>:null}
   </form>}
  </div>}
 </div>;
}
