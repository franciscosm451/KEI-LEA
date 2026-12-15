import React from "react";
type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "tertiary"; isLoading?: boolean };
export function Button({variant="primary",isLoading=false,className="",disabled,children,...props}:Props){
 return <button {...props} disabled={disabled||isLoading} className={`inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${variant==="primary"?"bg-primary text-white hover:opacity-90":"border border-border bg-surface text-primary hover:bg-inset"} ${className}`}>{isLoading?"Procesando…":children}</button>;
}
