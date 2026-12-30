import {blood,render,text} from '../domain/blood.js'
// TextEncoder would silently convert lone surrogates into U+FFFD.
export function escapeMarkup(value){
  const input=String(value??'').replace(/[\ud800-\udfff]/gu,' ')
  return text(input,(p,n)=>render((q,m)=>blood().fmt_markup(p,n,q,m),input.length*6+1))
}
