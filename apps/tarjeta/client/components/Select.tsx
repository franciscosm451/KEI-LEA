import React, { createContext, useContext } from "react";
type Ctx={value:string;onValueChange:(v:string)=>void};
const SelectContext=createContext<Ctx|null>(null);
export function Select({value,onValueChange,children}:{value:string;onValueChange:(v:string)=>void;children:React.ReactNode}){return <SelectContext.Provider value={{value,onValueChange}}>{children}</SelectContext.Provider>}
export function SelectTrigger({children,...props}:React.SelectHTMLAttributes<HTMLSelectElement>){const ctx=useContext(SelectContext);return <select {...props} value={ctx?.value??""} onChange={e=>ctx?.onValueChange(e.target.value)} className={`rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-primary ${props.className??""}`}>{children}</select>}
export function SelectValue(){return null}
export function SelectContent({children}:{children:React.ReactNode}){return <>{children}</>}
export function SelectItem({value,children}:{value:string;children:React.ReactNode}){return <option value={value}>{children}</option>}
