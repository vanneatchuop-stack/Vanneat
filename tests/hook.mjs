import {registerHooks} from 'node:module';
registerHooks({resolve(s,c,n){return s==='cloudflare:workers'?{url:'data:text/javascript,export class DurableObject{constructor(c,e){this.ctx=c;this.env=e}}',shortCircuit:true}:n(s,c)}});
