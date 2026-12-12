import path from "node:path"
export default {
  poweredByHeader:false,devIndicators:false,reactStrictMode:true,
  outputFileTracingRoot:path.resolve(import.meta.dirname,'../..'),
  async rewrites(){return [{source:'/api/:path*',destination:(process.env.INTERNAL_API||'http://127.0.0.1:4100')+'/api/:path*'}]},
  async headers(){return [{source:'/:path*',headers:[
  {key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'no-referrer'},
  {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
  {key:'X-Frame-Options',value:'DENY'},
  {key:'Content-Security-Policy',value:"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; font-src 'self' data:; img-src 'self' data: blob:; connect-src 'self' ws:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'"+(process.env.NODE_ENV==='development'?" 'unsafe-eval'":"")}
  ]}]}
}
