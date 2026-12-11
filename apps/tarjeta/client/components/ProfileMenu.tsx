import React,{useEffect,useState} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentUser,onAuthChange,sendPasswordRecovery,setNewPassword,signInWithEmail,signOut,signUpWithEmail } from "../../../shared/auth-client";
import type { User } from "@supabase/supabase-js";

export function ProfileMenu({variant="avatar"}:{variant?:"avatar"}){
 const qc=useQueryClient();
 const [user,setUser]=useState<User|null>(null);
 const [open,setOpen]=useState(false);
 const [mode,setMode]=useState<"login"|"signup"|"recover"|"password">("login");
 const [email,setEmail]=useState("");
 const [fullName,setFullName]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 useEffect(()=>{
  let active=true;
  getCurrentUser().then(u=>{if(active)setUser(u)}).catch(()=>{});
  const unsubscribe=onAuthChange((event,session)=>{
   if(!active)return;
   setUser(session?.user??null);
   if(event==="PASSWORD_RECOVERY"){setMode("password");setOpen(true)}
  });
  if(window.location.hash.includes("type=recovery")){setMode("password");setOpen(true)}
  return()=>{active=false;unsubscribe()};
 },[]);
 async function submit(e:React.FormEvent){
  e.preventDefault();setBusy(true);setError("");setMessage("");
  try{
   if(mode==="login"){
    await signInWithEmail(email,password);
    setUser(await getCurrentUser());await qc.invalidateQueries();setOpen(false);setPassword("");
   }else if(mode==="signup"){
    const data=await signUpWithEmail(email,password,fullName);
    if(data.session){
     setUser(data.user);await qc.invalidateQueries();setOpen(false);
    }else{
     setMessage("Tu cuenta se creó. Revisa tu correo para confirmar la dirección y después inicia sesión.");
    }
   }else if(mode==="recover"){
    await sendPasswordRecovery(email,window.location.origin);
    setMessage("Te enviamos un enlace para restablecer tu contraseña. Revisa tu correo.");
   }else{
    await setNewPassword(password);
    setUser(await getCurrentUser());await qc.invalidateQueries();setOpen(false);setMode("login");setPassword("");
    window.history.replaceState({},document.title,window.location.pathname);
   }
  }catch(err){setError(err instanceof Error?err.message:"No se pudo completar la operación.")}
  finally{setBusy(false)}
 }
 async function logout(){setBusy(true);try{await signOut();setUser(null);await qc.invalidateQueries();setOpen(false)}catch(err){setError(err instanceof Error?err.message:"No se pudo cerrar sesión")}finally{setBusy(false)}}
 const label=user?.email?.[0]?.toUpperCase()??"↗";
 return <div className="relative">
  <button type="button" aria-label={user?.email??"Iniciar sesión"} onClick={()=>{setError("");setMessage("");setOpen(v=>!v)}} className="flex size-10 items-center justify-center rounded-full border border-border bg-surface text-sm font-semibold text-primary shadow-sm">{label}</button>
  {open&&<div className="absolute right-0 z-50 mt-2 w-[min(88vw,20rem)] rounded-2xl border border-border bg-surface p-4 text-left text-primary shadow-xl">
   <div className="mb-3 flex items-center justify-between"><strong className="text-sm">{user?"Tu cuenta":"Mi cuenta"}</strong><button type="button" onClick={()=>setOpen(false)} className="text-secondary">✕</button></div>
   {user?<><p className="mb-3 break-all text-sm text-secondary">{user.email}</p><button type="button" onClick={logout} disabled={busy} className="w-full rounded-xl border border-border px-3 py-2 text-sm font-medium disabled:opacity-50">{busy?"Cerrando…":"Cerrar sesión"}</button></>
   :<form onSubmit={submit} className="space-y-3">
    <p className="text-xs text-secondary">{mode==="login"?"Inicia sesión con tu correo.":mode==="signup"?"Crea tu cuenta nueva de KEIKEN.":mode==="recover"?"Te enviaremos un enlace para restablecer tu contraseña.":"Crea tu nueva contraseña."}</p>
    {mode==="signup"&&<label className="block text-xs font-medium text-secondary">Nombre completo<input type="text" required autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>}
    {mode!=="password"&&<label className="block text-xs font-medium text-secondary">Correo<input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>}
    {mode!=="recover"&&<label className="block text-xs font-medium text-secondary">{mode==="password"?"Nueva contraseña":"Contraseña"}<input type="password" required minLength={8} autoComplete={mode==="login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-primary"/></label>}
    {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}{message&&<p className="text-xs text-emerald-700">{message}</p>}
    <button disabled={busy} className="w-full rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy?"Procesando…":mode==="login"?"Iniciar sesión":mode==="signup"?"Crear cuenta":mode==="recover"?"Enviar enlace":"Guardar contraseña"}</button>
    {mode==="login"?<><button type="button" onClick={()=>{setMode("signup");setError("");setMessage("")}} className="w-full text-xs text-secondary underline">Crear una cuenta nueva</button><button type="button" onClick={()=>{setMode("recover");setError("");setMessage("")}} className="w-full text-xs text-secondary underline">Olvidé mi contraseña</button></>:mode==="signup"?<button type="button" onClick={()=>{setMode("login");setError("");setMessage("")}} className="w-full text-xs text-secondary underline">Ya tengo una cuenta</button>:mode==="recover"?<button type="button" onClick={()=>setMode("login")} className="w-full text-xs text-secondary underline">Volver a iniciar sesión</button>:null}
   </form>}
  </div>}
 </div>;
}
