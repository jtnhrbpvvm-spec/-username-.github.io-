// The user's five supplied six-frame sequences, converted offline into compact
// transparent 3x2 WebP atlases. Frame order and GIF frame timing are preserved.
(()=>{
 const cell=384,rows=[[20039,180],[20048,180],[20093,450],[20225,450],[20226,450]];
 for(const [gfx,ms] of rows){
  const file='../skill-effects/sword-palace-skill-'+gfx+'-v1.webp';
  NPC_EFFECT_DATA[gfx]={
   attribute:0,palaceSource:true,parts:[],
   directions:{'d0/idle':Array.from({length:6},(_,i)=>[file,-192,-300,cell,cell,ms,i%3*cell,Math.floor(i/3)*cell])}
  };
 }
})();
