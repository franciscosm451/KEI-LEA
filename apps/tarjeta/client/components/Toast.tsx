import React,{useEffect,useState} from "react";
type Item={id:number;kind:"success"|"error";message:string};
const listeners=new Set<(item:Item)=>void>();let seq=0;
function emit(kind:Item["kind"],message:string){const item={id:++seq,kind,message};listeners.forEach(fn=>fn(item));}
export const toast=Object.assign((message:string)=>emit("success",message),{success:(message:string)=>emit("success",message),error:(message:string)=>emit("error",message)});
export function Toaster({position="top-center"}:{position?:string}){
 const [items,setItems]=useState<Item[]>([]);
 useEffect(()=>{const fn=(item:Item)=>{setItems(v=>[...v,item]);window.setTimeout(()=>setItems(v=>v.filter(x=>x.id!==item.id)),3500)};listeners.add(fn);return()=>{listeners.delete(fn)}},[]);
 return <div className={`pointer-events-none fixed z-[100] ${position==="top-center"?"left-1/2 top-4 -translate-x-1/2":"bottom-4 right-4"} flex w-[min(92vw,28rem)] flex-col gap-2`} aria-live="polite">{items.map(item=><div key={item.id} className={`rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${item.kind==="success"?"bg-emerald-700":"bg-red-700"}`}>{item.message}</div>)}</div>;
}
