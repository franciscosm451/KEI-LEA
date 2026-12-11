import React from "react";
export function Textarea({className="",...props}:React.TextareaHTMLAttributes<HTMLTextAreaElement>){return <textarea {...props} className={`w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-primary outline-none focus:border-border-strong focus:ring-2 focus:ring-primary/10 ${className}`}/>;}
