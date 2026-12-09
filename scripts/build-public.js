const fs = require("fs");
const path = require("path");

const root=process.cwd();const out=path.join(root,"dist");fs.mkdirSync(out,{recursive:true});
for(const file of ["onboard.html","agent-team-vault.html"]){const src=path.join(root,file);if(fs.existsSync(src)){fs.copyFileSync(src,path.join(out,file));if(file==="onboard.html"){fs.copyFileSync(src,path.join(out,"index.html"));}}}
const server=`const http=require("http");const fs=require("fs");const path=require("path");
const root=__dirname;const types={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json; charset=utf-8",".png":"image/png",".svg":"image/svg+xml",".ico":"image/x-icon",".woff2":"font/woff2"};
http.createServer((req,res)=>{try{let p=decodeURIComponent((req.url||"/").split("?")[0]);if(p==="/")p="/onboard.html";const file=path.resolve(root,"."+p);if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(403);res.end("Forbidden");return;}if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end("Not found");return;}res.writeHead(200,{"Content-Type":types[path.extname(file).toLowerCase()]||"application/octet-stream","X-Content-Type-Options":"nosniff","Cache-Control":"no-cache"});fs.createReadStream(file).pipe(res);}catch{res.writeHead(400);res.end("Bad request");}}).listen(Number(process.env.PORT||3000),"0.0.0.0",()=>console.log("INTENTRA static product server listening on port "+(process.env.PORT||3000)));`;
fs.writeFileSync(path.join(out,"index.js"),server);
console.log("Public static build written to dist/");
