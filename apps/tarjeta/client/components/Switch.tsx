import React from "react";
type Props={checked:boolean;onCheckedChange:(checked:boolean)=>void;"aria-label"?:string};
export function Switch({checked,onCheckedChange,...props}:Props){return <button type="button" role="switch" aria-checked={checked} {...props} onClick={()=>onCheckedChange(!checked)} className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${checked?"bg-primary":"bg-inset"}`}><span className={`inline-block size-4 rounded-full bg-white shadow transition ${checked?"translate-x-6":"translate-x-1"}`}/></button>;}
