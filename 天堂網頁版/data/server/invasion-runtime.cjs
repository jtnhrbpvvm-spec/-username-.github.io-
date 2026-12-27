'use strict';
const {createCoordinator,createPlayerHandler,createGMHandler}=require('./invasion-live.cjs');
// Mount on a single, durable HTTPS service (or behind a TLS reverse proxy).
// No automatic cloud startup, no dev map override, no browser-accessible tick.
function createInvasionRuntime({verifyGM,origins=[],onError=()=>{},...options}){
 const worker=createCoordinator(options),player=createPlayerHandler(worker,{origins}),gm=createGMHandler(worker,{origins,verifyGM});
 let timer=null,busy=false,scheduledAt=0;
 async function cycle(){
  if(busy)return;busy=true;
  try{await worker.tick();if(Date.now()-scheduledAt>=15000){scheduledAt=Date.now();await worker.scheduled();}}
  catch(e){onError(e);}finally{busy=false;}
 }
 return {worker,handle(req,res){return new URL(req.url,'http://localhost').pathname==='/api/invasion/gm'?gm(req,res):player(req,res);},
  async start(){if(timer)return;await worker.recover();timer=setInterval(cycle,1000);timer.unref?.();},
  stop(){if(timer)clearInterval(timer);timer=null;},cycle};
}
module.exports={createInvasionRuntime};
