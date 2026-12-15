import {test,assert,assertEqual} from "./runner.js";
import {BOSS,ELITE,HARD_ROUTE,HARD_ELITE,HARD_BOSS,beginStage,remaining,settleBattle,unlocked} from "../src/core/stages.js";
import {normalizeTraining,trainedHero} from "../src/core/training.js";
import {ITEMS,inventory,addGear,synthesize} from "../src/core/equipment.js";
import {chapterEncounter} from "../src/core/prologue.js";
import {createEmptyFormation} from "../src/core/rules.js";

const open = () => normalizeTraining({gear:{}, owned:[], stages:{[BOSS]:{cleared:true}}});
const roll = (...values) => ({next:()=>values.shift() ?? 0.9999});

test("困难","普通首领胜利解锁两关，独立限次，失败扣次，跨日重置，首通各50",()=>{
  const locked=normalizeTraining({gear:{},owned:[],prologueCleared:true});
  let d=open();
  for(const key of HARD_ROUTE) {
    assert(!unlocked(locked,key));
    assert(beginStage(locked,key,"A")===locked);
    assert(unlocked(d,key));
    for(let i=0;i<3;i++) {
      assertEqual(remaining(d,key,"A"),3-i);
      const before=d.yuanbao;
      d=beginStage(d,key,"A");
      d=normalizeTraining(settleBattle(d,i?"player":"enemy",key,roll()).next);
      assertEqual(d.yuanbao-before,i===1?50:0);
    }
    assert(beginStage(d,key,"A")===d);
    assertEqual(remaining(d,key,"B"),3);
    assertEqual(remaining(d,ELITE,"A"),10);
    assertEqual(remaining(d,BOSS,"A"),5);
  }
  assertEqual(d.yuanbao,100);
});

test("困难","铜银装备互斥，金装碎片与指定武将碎片独立结算，边界不多发",()=>{
  for(const key of HARD_ROUTE){
    const elite=key===HARD_ELITE;
    const hero=elite?"yellowchief":"zhangmancheng";
    const limit=elite?0.6:0.1;
    const win=(...v)=>settleBattle(open(),"player",key,roll(...v)).next;
    const bronze=normalizeTraining(win(0.299,0,0.019,limit-0.001));
    assertEqual(inventory(bronze)[0].tier,0);
    assertEqual(bronze.fragments.gold,1);
    assertEqual(bronze.fragments.rainbow,0);
    assertEqual(bronze.shards[hero],1);
    const silver=win(0.30,0,0.02,limit);
    assertEqual(inventory(silver)[0].tier,1);
    assertEqual(silver.fragments.gold,0);
    assertEqual(silver.shards[hero],0);
    assertEqual(inventory(win(0.38)).length,0);
  }
});

test("合成","金装15、彩装20，覆盖所有款式，重复入包、图鉴和存档，满包不扣",()=>{
  for(const [kind,tier,cost] of [["gold",2,15],["rainbow",3,20]]){
    let d=open();
    d.fragments[kind]=cost-1;
    assert(!synthesize(d,kind,roll()));
    d.fragments[kind]=cost;
    const pool=ITEMS.filter(item=>item.tier===tier);
    pool.forEach((item,i)=>{
      const existing=addGear({},item.id);
      const result=synthesize({...d,gear:existing},kind,roll((i+0.5)/pool.length));
      assertEqual(result.item.id,item.id);
      const saved=normalizeTraining(result.next);
      assertEqual(saved.fragments[kind],0);
      assertEqual(saved.discovered.length,1);
      assertEqual(saved.gear[item.id+"-2"].level,1);
    });
    for(let i=0;i<50;i++) d.gear=addGear(d.gear,"weapon0");
    assert(!synthesize(d,kind,roll()));
    assertEqual(d.fragments[kind],cost);
  }
});

test("困难","不强制诸葛亮，签到阵容可养成通关，首领强于精英",()=>{
  const formation=createEmptyFormation();
  const ids=["zhangfei","huangfusong","zhujun"];
  ids.forEach((id,i)=>formation.starters[i].mainId=id);
  function fight(key,level){
    const heroes=Object.fromEntries(ids.map(id=>[id,trainedHero(id,{level,skill:5})]));
    const battle=chapterEncounter(key,heroes,formation);
    assertEqual(battle.events[0].units.find(u=>u.side==="player").heroId,"zhangfei");
    return battle.winner;
  }
  assertEqual(fight(HARD_ELITE,20),"enemy");
  assertEqual(fight(HARD_ELITE,30),"player");
  assertEqual(fight(HARD_BOSS,30),"enemy");
  assertEqual(fight(HARD_BOSS,40),"player");
});
