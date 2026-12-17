// In-memory totals for one demo session. A missing measurement is never a zero.
export function createTokenSession(){
 let tokens=0,incomplete=false;
 return {
  record(payload){
   if(payload?.planner?.promptUsed===false)return;
   const metrics=payload?.metrics;
   for(const value of [metrics?.promptTokens,metrics?.outputTokens]){
    if(Number.isSafeInteger(value)&&value>=0&&Number.isSafeInteger(tokens+value))tokens+=value;
    else incomplete=true;
   }
   if(metrics?.tokenUsageComplete!==true)incomplete=true;
  },
  reset(){tokens=0;incomplete=false;},
  snapshot(){return {tokens,incomplete};}
 };
}
