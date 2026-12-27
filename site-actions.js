// Radar Agent site actions — read-only, grounded in live Dexscreener data.
// Same scoring bands as Radar Bot's web demo (liquidity 30, volume 20,
// pool age 15, price action 15, trade balance 10, value-vs-liquidity 10).
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const logScore=(v,lo,hi,pts)=>!v||v<=0?0:clamp((Math.log10(v)-Math.log10(lo))/(Math.log10(hi)-Math.log10(lo)),0,1)*pts;
export function scorePair(p,now=Date.now()){
  const liq=p.liquidity?.usd||0, vol=p.volume?.h24||0;
  const ageDays=p.pairCreatedAt?Math.max(0,(now-p.pairCreatedAt)/86400000):0;
  const change=p.priceChange?.h24??null;
  const buys=p.txns?.h24?.buys||0, sells=p.txns?.h24?.sells||0;
  const fdv=p.fdv||p.marketCap||0;
  const parts={liquidity:logScore(liq,1e3,1e7,30),volume:logScore(vol,1e3,1e7,20),
    age:clamp(ageDays/90,0,1)*15,price:change==null?7.5:clamp(1-Math.abs(change)/100,0,1)*15,
    balance:(buys+sells)>0?(1-Math.abs(buys-sells)/(buys+sells))*10:0,
    backing:(fdv>0&&liq>0)?clamp(Math.log10(liq/fdv*100+1)/2,0,1)*10:0};
  const total=Math.round(Object.values(parts).reduce((a,b)=>a+b,0));
  const verdict=total>=70?"Looks solid":total>=45?"Be careful":"High risk";
  const reasons=[
    liq>=1e5?`Deep liquidity ($${Math.round(liq).toLocaleString()} in the biggest pool).`:liq>=1e4?`Liquidity is moderate ($${Math.round(liq).toLocaleString()}).`:`Liquidity is thin ($${Math.round(liq).toLocaleString()}) — selling could move the price a lot.`,
    vol>=1e5?`Active trading: $${Math.round(vol).toLocaleString()} volume in 24h.`:vol>=1e4?`Some trading: $${Math.round(vol).toLocaleString()} volume in 24h.`:`Quiet: only $${Math.round(vol).toLocaleString()} traded in 24h.`,
    `Biggest pool is ${Math.floor(ageDays)} days old (pool age, not token age).`];
  if(change!=null)reasons.push(`Price ${change>=0?"up":"down"} ${Math.abs(change).toFixed(1)}% in 24h.`);
  if(buys+sells>0)reasons.push(`Trades in 24h: ${buys.toLocaleString()} buys vs ${sells.toLocaleString()} sells.`);
  const maxes={liquidity:30,volume:20,age:15,price:15,balance:10,backing:10};
  const labels={liquidity:"liquidity depth",volume:"24h trading volume",age:"biggest-pool age",price:"24h price move",balance:"buy/sell balance",backing:"value vs liquidity"};
  const drags=Object.keys(maxes).map(k=>({label:labels[k],got:Math.round(parts[k]),max:maxes[k],lost:maxes[k]-parts[k]}))
    .filter(d=>d.lost>=2).sort((a,b)=>b.lost-a.lost).slice(0,3);
  return {ok:true,token:{name:p.baseToken?.name,symbol:p.baseToken?.symbol,mint:p.baseToken?.address},
    verdict,score:total,scale:"70+ Looks solid · 45–69 Be careful · under 45 High risk",
    reasons,drags,priceUsd:p.priceUsd?Number(p.priceUsd):null,liquidityUsd:liq,volume24hUsd:vol,
    marketCapUsd:fdv>0?fdv:null,poolAgeDays:Math.floor(ageDays),dexscreenerUrl:p.url,
    limits:"Scores the biggest Solana pool on Dexscreener only. Does not check contract safety, holder concentration or liquidity locks. Not financial advice."};
}
export async function checkToken(mint,fetchFn=fetch){
  const m=String(mint||"").match(/[1-9A-HJ-NP-Za-km-z]{32,44}/);
  if(!m)return {ok:false,reason:"That does not look like a Solana token address (32–44 characters)."};
  const addr=m[0];
  let data;
  for(let attempt=0;attempt<2;attempt++){
    try{
      const ctrl=new AbortController();const t=setTimeout(()=>ctrl.abort(),12000);
      const r=await fetchFn("https://api.dexscreener.com/latest/dex/tokens/"+encodeURIComponent(addr),{signal:ctrl.signal});
      clearTimeout(t);
      if(!r.ok)throw new Error("http "+r.status);
      data=await r.json();break;
    }catch(e){ if(attempt===1)return {ok:false,reason:"Dexscreener took too long to answer. Wait a few seconds and ask again."};
      await new Promise(res=>setTimeout(res,1500)); }
  }
  let pairs=(data?.pairs||[]).filter(p=>p.chainId==="solana"&&p.baseToken?.address===addr);
  if(!pairs.length)pairs=(data?.pairs||[]).filter(p=>p.chainId==="solana");
  if(!pairs.length)return {ok:false,reason:"No Solana trading pool found for that address yet. It may be brand new, or the address may be wrong."};
  pairs.sort((a,b)=>((b.liquidity?.usd)||0)-((a.liquidity?.usd)||0));
  return scorePair(pairs[0]);
}
export const actions={
  check_token:{effect:"read",description:"Check a Solana token mint: verdict, score, reasons from live Dexscreener data.",
    parameters:{type:"object",properties:{mint:{type:"string"}},required:["mint"]},
    handler:({mint})=>checkToken(mint)},
  get_radar_state:{effect:"read",description:"What Radar Agent can and cannot check.",
    parameters:{type:"object",properties:{}},
    handler:async()=>({ok:true,can:["Score a Solana token's biggest Dexscreener pool (liquidity, volume, pool age, price action, trade balance, value vs liquidity)","Explain the verdict in plain words with reasons and score drags"],
      cannot:["Contract safety, holder concentration, liquidity locks (Telegram Radar Bot adds RugCheck/Jupiter)","Trading, wallets, price prediction"],telegram:"https://t.me/radarssol_scanbot"})}
};
