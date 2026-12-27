// Radar Agent browser runtime — own implementation for the Open Agentic Web
// MVP profile: loads agent-manifest.json + the published network JSON,
// validates the graph, runs front agent -> specialist delegation, and
// dispatches website_* site actions. Deterministic agents need no key;
// optional BYOK settings are stored only in this browser and a key is
// sent only to the router the visitor chooses (never to peer sites).
export async function loadNetwork(base="./",fetchFn=fetch){
  const manifest=await (await fetchFn(base+"agent-manifest.json")).json();
  const entry=manifest.networks?.[0];
  if(!entry?.name||!entry?.front_man||!entry?.hocon)throw new Error("Manifest missing network name/front_man/hocon");
  const network=await (await fetchFn(new URL(entry.hocon,new URL(base,location.href)))).json();
  validate(network,entry);
  return {manifest,entry,network};
}
export function validate(network,entry){
  const tools=network.tools||[];
  const names=new Set();
  for(const t of tools){ if(!t.name)throw new Error("Agent without name");
    if(names.has(t.name))throw new Error("Duplicate agent "+t.name); names.add(t.name); }
  const front=entry?.front_man||network.metadata?.front_man;
  if(!names.has(front))throw new Error("Front agent not in network: "+front);
  for(const t of tools)for(const ref of t.tools||[]){
    if(typeof ref==="string"&&!ref.startsWith("website_")&&!ref.startsWith("http")&&!names.has(ref))
      throw new Error(`Agent ${t.name} references missing agent ${ref}`);
  }
  return true;
}
export function createRuntime({network,entry,actions,onEvent=()=>{}}){
  const agents=Object.fromEntries(network.tools.map(t=>[t.name,t]));
  const front=entry.front_man;
  let steps=0;
  async function callAction(name,args){
    const action=actions[name];
    if(!action)throw new Error("Unknown site action "+name);
    if(action.effect!=="read")throw new Error("Radar Agent only runs read actions");
    onEvent({type:"tool",name:"website_"+name,args});
    return action.handler(args);
  }
  async function runAgent(name,request,depth=0){
    if(depth>4||++steps>12)throw new Error("Execution limit reached");
    const agent=agents[name]; if(!agent)throw new Error("Missing agent "+name);
    onEvent({type:"agent",name});
    const mint=String(request).match(/[1-9A-HJ-NP-Za-km-z]{32,44}/)?.[0];
    if(name==="risk_analyst"){
      if(!mint)return "Paste a Solana mint address and I'll check it.";
      const r=await callAction("check_token",{mint});
      if(!r.ok)return r.reason;
      const drag=r.drags.length?`\nWhat held the score back: ${r.drags.map(d=>`${d.label} (${d.got}/${d.max})`).join(", ")}.`:"";
      return `${r.verdict} — ${r.token.name} (${r.token.symbol}), score ${r.score}/100.\n${r.scale}\n• ${r.reasons.join("\n• ")}${drag}\nLiquidity $${Math.round(r.liquidityUsd).toLocaleString()} · Volume 24h $${Math.round(r.volume24hUsd).toLocaleString()} · Pool age ${r.poolAgeDays} days.\n${r.limits}\nDexscreener: ${r.dexscreenerUrl}`;
    }
    // front agent
    if(mint&&agent.tools.includes("risk_analyst")){
      onEvent({type:"delegate",from:name,to:"risk_analyst"});
      return runAgent("risk_analyst",request,depth+1);
    }
    if(/buy|sell|trade|wallet|seed|private key|will.*(moon|pump|price)/i.test(request))
      return "I don't trade, touch wallets, or predict prices. Paste a Solana mint and I'll give a grounded risk read instead.";
    const state=await callAction("get_radar_state",{});
    return `I check Solana tokens: paste a mint address (try BONK or WIF below).\nCan: ${state.can.join("; ")}.\nCan't: ${state.cannot.join("; ")}.\nFull bot: ${state.telegram}`;
  }
  return {front,ask:(request)=>{steps=0;return runAgent(front,request);}};
}
