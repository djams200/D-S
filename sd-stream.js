/* D&S : بث الفيديوهات الكبيرة المقسمة من التخزين بدون تحميلها كاملة */
(function(){
  var MAN={};
  function sleep(ms){return new Promise(function(r){setTimeout(r,ms)})}
  async function manifest(base,path){
    var k=base+'|'+path;if(MAN[k])return MAN[k];
    var r=await fetch(base+'/storage/v1/object/public/sd-media/'+path);
    if(!r.ok)throw new Error('manifest');
    var m=await r.json();MAN[k]=m;return m}
  async function serve(req,u,enc){
    try{
      var path=decodeURIComponent(enc.replace(/\.mp4$/,'')),base=u.searchParams.get('b');
      var m=await manifest(base,path),size=m.size,ps=m.ps,type=m.type||'video/mp4';
      var s=0,e=size-1,partial=false,rg=req.headers.get('range');
      if(rg){var x=/bytes=(\d*)-(\d*)/.exec(rg);
        if(x){partial=true;
          if(x[1]!==''){s=+x[1];if(x[2]!=='')e=Math.min(+x[2],size-1)}
          else if(x[2]!==''){s=Math.max(0,size-(+x[2]))}}}
      if(s>e||s>=size)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
      var pre=path.replace(/\.cv$/,''),pos=s,STEP=2*1024*1024;
      var body=new ReadableStream({
        async pull(ctrl){
          if(pos>e){ctrl.close();return}
          var pi=Math.floor(pos/ps),p0=pi*ps,from=pos-p0,to=Math.min(e,p0+ps-1,pos+STEP-1)-p0,r=null;
          for(var t=0;t<5&&!r;t++){
            try{
              var rr=await fetch(base+'/storage/v1/object/public/sd-media/'+pre+'-'+pi+'.p',{headers:{Range:'bytes='+from+'-'+to}});
              if(rr.status===206||rr.status===200)r=rr;else await sleep(400*(t+1))
            }catch(_){await sleep(400*(t+1))}}
          if(!r){ctrl.error(new Error('part'));return}
          var buf=new Uint8Array(await r.arrayBuffer());
          ctrl.enqueue(r.status===200?buf.subarray(from,to+1):buf);
          pos=p0+to+1},
        cancel:function(){pos=e+1}});
      var h={'Content-Type':type,'Accept-Ranges':'bytes','Content-Length':String(e-s+1),'Cache-Control':'no-store'};
      if(partial)h['Content-Range']='bytes '+s+'-'+e+'/'+size;
      return new Response(body,{status:partial?206:200,headers:h})
    }catch(err){return new Response('x',{status:502})}}
  self.addEventListener('fetch',function(e){
    var u=new URL(e.request.url),i=u.pathname.indexOf('/sdcv/');
    if(i<0)return;
    e.stopImmediatePropagation();
    e.respondWith(serve(e.request,u,u.pathname.slice(i+6)))});
})();
