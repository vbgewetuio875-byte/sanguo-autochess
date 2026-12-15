import { test, assert, assertEqual, assertDeepEqual } from "./runner.js";
import { checkinState, claimDay } from "../src/core/checkin.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { BOSS } from "../src/core/stages.js";
import { inventory, addGear, salvage } from "../src/core/equipment.js";

const fresh = () => normalizeTraining({ owned:[], gear:{}, stages:{ [BOSS]:{cleared:true} } });
const date = n => "2026-12-" + String(n).padStart(2,"0");
const claim = (d,n) => claimDay(d,date(n)).next;

test("签到","首关通关不解锁，第七关通关的旧档可立即领取，存档独立",()=>{
  const early = normalizeTraining({prologueCleared:true,gear:{},owned:[]});
  assert(!checkinState(early,date(1)).unlocked);
  assert(claim(early,1)===early);
  const a=fresh(), b=fresh();
  assertEqual(claim(a,1).yuanbao,900);
  assertEqual(a.yuanbao,0);
  assert(checkinState(b,date(1)).ready);
});

test("签到","七天按序发放，漏签不断档，保存重载、同日和日期回退不重领",()=>{
  let d=fresh();
  for (let i=1;i<=7;i++) {
    d=normalizeTraining(JSON.parse(JSON.stringify(claim(d,2*i))));
    assertEqual(d.checkin.count,i);
    assertEqual(d.yuanbao,i>=4?1800:900);
    assertEqual(inventory(d).length,i>=6?5:i>=2?4:0);
    assert(claim(d,2*i)===d && claim(d,2*i-1)===d);
    for (const [day,id] of [[3,"huangfusong"],[5,"zhujun"],[7,"zhangfei"]])
      assertEqual(Boolean(trainingMap(d)[id]),i>=day);
  }
  assertDeepEqual(inventory(d).map(x=>x.name),["赤霄","金麟铠","照夜白","观星囊","丈八蛇矛"]);
  assertEqual(d.discovered.length,5);
  assert(claimDay(d,"2027-01-01").next===d);
});

test("签到","重复武将转为本人碎片，不修改招募保底，装备允许重复",()=>{
  let d=normalizeTraining({...fresh(),owned:["zhangfei","huangfusong","zhujun"],pity4:7,pity5:61,
    gear:{weapon2:{level:12},weapon3_snake:{level:20}}});
  for(let i=1;i<=7;i++) d=claim(d,i);
  for(const id of d.owned) assertEqual(d.shards[id],10);
  assertEqual(d.owned.length,3);
  assertEqual(d.gear["weapon2-2"].level,1);
  assertEqual(d.gear["weapon3_snake-2"].level,1);
  assertEqual(d.gear.weapon3_snake.level,20);
  assertEqual(d.pity4,7);
  assertEqual(d.pity5,61);
});

test("签到","整套金装和蛇矛空间不足时不扣资格，清理后当天可领",()=>{
  let d=claim(fresh(),1);
  for(let i=0;i<47;i++) d.gear=addGear(d.gear,"armor0");
  assert(claim(d,2)===d);
  d=claim(salvage(d,"armor0"),2);
  assertEqual(inventory(d).length,50);
  for(let i=3;i<=5;i++) d=claim(d,i);
  assert(claim(d,6)===d);
  d=claim(salvage(d,"armor0-2"),6);
  assertEqual(d.checkin.count,6);
  assertEqual(d.gear.weapon3_snake.level,1);
});
