import { BONDS, formationIds, resolveBonds } from "../src/core/bonds.js";
import { equip } from "../src/core/equipment.js";
import { executePreAttackControl, rollHits } from "../src/core/skills.js";
import { test, assert, assertEqual } from "./runner.js";
import { HEROES, HERO_MAP, DEFAULT_PLAYER_FORMATION } from "../src/core/heroes.js";
import { normalizeTraining, trainingMap, trainedHero, upgrade, STATS } from "../src/core/training.js";
import { runBattle } from "../src/core/battle.js";

for (const base of HEROES) {
  test("武将养成", base.name + " 四维逐级增加，技能倍率与文案同步", () => {
    let prev = trainedHero(base.id, { level: 1, skill: 1 });
    for (let level = 2; level <= 60; level++) {
      const hero = trainedHero(base.id, { level, skill: Math.min(level, 10) });
      for (const stat of Object.keys(STATS)) assert(hero.stats[stat] > prev.stats[stat]);
      if (level <= 10) {
        const keys = Object.keys(base.skill).filter(k => /[Mm]ultiplier$|Ratio$/.test(k) && k !== "selfCostRatio");
        assert(keys.length > 0);
        for (const k of keys) {
          assert(hero.skill[k] > prev.skill[k]);
          assert(hero.skill.description.includes(Math.round(hero.skill[k] * 100) + "%"));
        }
        assertEqual(hero.skill.chance, base.skill.chance);
        assertEqual(hero.skill.selfCostRatio, base.skill.selfCostRatio);
      }
      prev = hero;
    }
  });
}

test("武将养成", "满级和道具不足均不扣费，旧档与异常数据可恢复", () => {
  let data = normalizeTraining({ scrolls: 204, books: 45, silver: 22200 });
  for (let i = 0; i < 59; i++) data = upgrade(data, "guanyu", "level");
  for (let i = 0; i < 9; i++) data = upgrade(data, "guanyu", "skill");
  assertEqual(data.ranks.guanyu.level, 60);
  assertEqual(data.ranks.guanyu.skill, 10);
  assertEqual(data.scrolls + data.books + data.silver, 0);
  for (const type of ["level", "skill"]) {
    assert(upgrade(data, "zhouyu", type) === data);
    const rich = { ...data, silver: 10000, books: 100, scrolls: 100 };
    assert(upgrade(rich, "guanyu", type) === rich);
  }
  const restored = normalizeTraining({ ranks: { guanyu: { level: 999, skill: -1 } } });
  assertEqual(restored.ranks.guanyu.level, 60);
  assertEqual(restored.ranks.guanyu.skill, 1);
  assertEqual(restored.ranks.zhouyu.level, 1);
});

test("武将养成", "同阵容仅我方主将四维与副将技能提升", () => {
  let data = upgrade(normalizeTraining({ owned: HEROES.map(h => h.id), gear: {} }), "guanyu", "level");
  data = upgrade(data, "zhaoyun", "skill");
  const { events } = runBattle({ playerFormation: DEFAULT_PLAYER_FORMATION,
    enemyFormation: DEFAULT_PLAYER_FORMATION, heroMap: trainingMap(data), enemyHeroMap: HERO_MAP, seed: 8 });
  const units = events[0].units;
  const player = units.find(u => u.side === "player");
  const enemy = units.find(u => u.side === "enemy");
  assertEqual(player.maxHp, Math.round((enemy.maxHp + 40) * 115 / 100)); // 刘备与张飞同阵激活桃园结义
  assert(player.skills.control.description.includes("64%"));
  assert(enemy.skills.control.description.includes("60%"));
});

test("品质", "二十六将五星，新武将可上阵且战斗保留品质与技能", () => {
  assertEqual(HEROES.filter(h => h.stars === 5).length, 26);
  assertEqual(HERO_MAP.yellowchief.stars, 3);
  assertEqual(HERO_MAP.luzhi.stars, 4);
  const team = { starters: ["yellowchief", "luzhi", null].map(mainId => ({ mainId, deputyIds: [] })), reserves: [] };
  // 固定双方都能在阵亡前发动新技能的随机序列。
  const result = runBattle({ playerFormation: team, enemyFormation: DEFAULT_PLAYER_FORMATION, seed: 1 });
  for (const id of ["yellowchief", "luzhi"]) {
    const hero = HERO_MAP[id];
    const unit = result.events[0].units.find(u => u.heroId === id);
    assertEqual(unit.stars, hero.stars);
    assert(result.events.some(e => e.type === "skill_trigger" && e.skillId === hero.skill.id));
  }
});

// GAME_DESIGN.md 星级规范。新增武将自动加入，特殊机制须经用户指定并单列测试。
const bands = {
  3: { sum:[4,5], peak:[2,2], troops:[20,25], chance:[20,25], single:[125,145], area:[75,90], effect:[20,34], passive:[5,8], step:[3,4], supportStep:[1,1] },
  4: { sum:[6,7], peak:[3,3], troops:[27,32], chance:[28,32], single:[150,160], area:[95,110], effect:[35,44], passive:[9,13], step:[5,5], supportStep:[2,2] },
  5: { sum:[9,11], peak:[4,5], troops:[35,50], chance:[35,40], single:[165,230], area:[115,135], effect:[45,110], passive:[15,20], step:[6,10], supportStep:[3,6] }
};

test("星级区间", "所有可养成武将的成长、概率、初始倍率与研习增幅", () => {
  for (const base of HEROES) {
    const check = (key, n) => {
      const [min,max] = bands[base.stars][key];
      assert(n >= min && n <= max, base.name + " " + key + " 越界 " + n);
    };
    const { growth, skill } = trainedHero(base.id, { level:1, skill:1 });
    const next = trainedHero(base.id, { level:1, skill:2 }).skill;
    const stats = growth.slice(0,3);
    check("sum", stats.reduce((a,b) => a+b));
    check("peak", Math.max(...stats));
    check("troops", growth[3]);
    if (skill.type === "passive") assert(!("chance" in skill));
    else if (skill.kind==="duan_chang") assert(skill.triggerOnDeath && skill.chance == null);
    else check("chance", Math.round(skill.chance * 100));
    const keys = Object.keys(skill).filter(k => /[Mm]ultiplier$|Ratio$/.test(k) && k !== "selfCostRatio");
    assert(keys.length > 0);
    for (const k of keys) {
      const kind = skill.type === "attack" ? (skill.kind === "huo_ji" ? "area" : "single")
        : skill.type === "passive" ? "passive" : "effect";
      const hits = skill.minHits ? (skill.minHits+skill.maxHits)/2 : skill.hits || 1;
      check(kind, Math.round(skill[k] * hits * 100));
      const step = Math.round((next[k] - skill[k]) * hits * 100);
      if (kind === "passive") assertEqual(step, 1);
      else check(kind === "single" ? "step" : "supportStep", step);
    }
  }
});

test("经略", "按兵力比例护援，排除敌军与阵亡者，同率按阵位，可保护自身", () => {
  const hero = HERO_MAP.luzhi;
  const actor = { id:"a", alive:true, hp:90, maxHp:100, side:"player", slotIndex:0,
    intellect:91, skills:{ control:{ hero, skill:hero.skill } } };
  const target = { ...actor, side:"enemy", hp:1 };
  const ally = { ...actor, id:"b", slotIndex:1, hp:150, maxHp:300 };
  const units = [target, { ...ally, alive:false, hp:0 }, { ...ally, slotIndex:2, id:"c" }, ally, actor];
  const events = [];
  const cast = roll => executePreAttackControl({ actor, target, units, events, round:1,
    rng:{ roll:chance => { assertEqual(chance, 0.3); return roll; } } });
  assert(!cast(false));
  assertEqual(events.length, 0);
  assert(cast(true));
  assertEqual(events[0].targetId, "b");
  assertEqual(ally.nextTakenReduction, 36);
  assertEqual(events.length, 2);
  actor.hp = 20;
  assert(cast(true));
  assertEqual(actor.nextTakenReduction, 36);
  assertEqual(target.nextDealPenalty, undefined);
});

test("黄天令", "强化自身与最高武力友军，同武力优先靠前席位，忽略阵亡者", () => {
  const hero = HERO_MAP.zhangmancheng;
  const actor = { id:"a", alive:true, side:"player", slotIndex:1, command:90,
    skills:{ control:{ hero, skill:hero.skill } } };
  const target = { ...actor, id:"e", side:"enemy", might:999 };
  const ally = { ...actor, id:"b", slotIndex:0, might:90 };
  const other = { ...ally, id:"c", slotIndex:2 };
  const units = [target, { ...ally, alive:false, might:100 }, other, ally, actor];
  const cast = () => executePreAttackControl({actor,target,units,events:[],round:1,rng:{roll:p=>p===0.3}});
  assert(cast());
  assertEqual(actor.nextDealBonus,36);
  assertEqual(ally.nextDealBonus,36);
  assertEqual(other.nextDealBonus,undefined);
  other.might++;
  assert(cast());
  assertEqual(other.nextDealBonus,36);
  assertEqual(target.nextDealBonus,undefined);
});

const squadOf = (...ids) => ({
  starters: [0,1,2].map(i => ({ mainId:ids[i] ?? null, deputyIds:[] })), reserves:[]
});
function forceSkill(id, chance = 1) {
  const h = HERO_MAP[id];
  return { ...h, skill:{ ...h.skill, chance } };
}

test("雷击", "只闪避普攻，以统率反击随机场上敌人，固定种子可重播", () => {
  assertEqual(HERO_MAP.zhangjiao.skill.chance, 0.35);
  const options = { playerFormation:squadOf("huangfusong","sunquan","guojia"),
    enemyFormation:squadOf("zhangjiao"), heroMap:{ ...HERO_MAP, zhangjiao:forceSkill("zhangjiao") },
    seed:42, maxRounds:3 };
  const { events } = runBattle(options);
  assertEqual(JSON.stringify(events), JSON.stringify(runBattle(options).events));
  const hits = events.filter(e => e.type === "damage" && e.source === "counter");
  assert(hits.length > 0 && new Set(hits.map(e => e.targetId)).size > 1);
  assert(hits.every(e => e.powerType === "command" && e.effectivePower === 99));
  assertEqual(events.filter(e => e.dodged).length, hits.length);
  assert(!events.some(e => e.type === "damage" && e.targetName === "张角"));
  const direct = runBattle({ ...options, playerFormation:squadOf("zhangliang"),
    heroMap:{ ...options.heroMap, zhangliang:forceSkill("zhangliang") } }).events;
  assert(direct.some(e => e.type === "damage" && e.skillName === "虎奋"));
  assert(!direct.some(e => e.skillId === "lei_ji"));
  const miss = runBattle({ ...options, heroMap:{ ...HERO_MAP, zhangjiao:forceSkill("zhangjiao",0) } }).events;
  assert(miss.some(e => e.type === "damage" && e.targetName === "张角"));
  assert(!miss.some(e => e.dodged));
});

test("汉末群英", "地缚符压制两位高武敌人，乘胜追击伤兵，镇军常驻", () => {
  const { events } = runBattle({ playerFormation:squadOf("zhangbao","zhujun"),
    enemyFormation:squadOf("huangfusong","zhangliang","guojia"), maxRounds:1,
    heroMap:{ ...HERO_MAP, zhangbao:forceSkill("zhangbao"), zhujun:forceSkill("zhujun") } });
  const seal = events.filter(e => e.type === "status_apply" && e.skillName === "地缚符");
  assertEqual(seal.map(e => e.targetName).join(","), "张梁,皇甫嵩");
  assertEqual(seal[0].amount,38);
  const buff = events.find(e => e.skillId === "zhen_jun");
  assertEqual(buff.might,92);
  assertEqual(buff.command,106);
  const first = events.find(e => e.actorName === "张宝" && e.type === "damage");
  assertEqual(events.find(e => e.skillId === "cheng_sheng").targetId,first.targetId);
});

test("崩坏","入场加成、三连击后仅扣一次，下一回合按已损兵力增伤",()=>{
  const team = squadOf("dongzhuo");
  team.starters[0].deputyIds=["zhangfei"];
  const {events}=runBattle({playerFormation:team,enemyFormation:squadOf("luzhi"),
    heroMap:{...HERO_MAP,zhangfei:forceSkill("zhangfei")},maxRounds:2,seed:5});
  const buffs=events.filter(e=>e.skillId==="beng_huai");
  assertEqual(buffs.length,1);
  assertEqual(buffs[0].command,117);
  assertEqual(buffs[0].maxHp,1534);
  assertEqual(buffs[0].hp,1534);
  const costs=events.filter(e=>e.type==="self_cost" && e.skillName==="崩坏");
  assertEqual(costs.length,2);
  assertEqual(costs[0].amount,61);
  const attacks=events.filter(e=>e.type==="damage" && e.actorName==="董卓");
  assertEqual(attacks.length,6);
  assert(events.indexOf(costs[0])>events.indexOf(attacks[2]));
  assert(attacks[3].rawDamage>attacks[0].rawDamage);
  const trained=trainedHero("dongzhuo",{level:1,skill:10});
  assert(trained.skill.description.includes("27%") && trained.skill.description.includes("4%"));
});

test("崩坏","副将提供被动，反击不额外扣兵，最后一兵不自损",()=>{
  const team=squadOf("xiahoudun");
  team.starters[0].deputyIds=["dongzhuo"];
  const {events}=runBattle({playerFormation:team,enemyFormation:squadOf("luzhi"),
    heroMap:{...HERO_MAP,xiahoudun:forceSkill("xiahoudun")},maxRounds:1});
  assertEqual(events.filter(e=>e.type==="self_cost").length,1);
  assert(events.some(e=>e.source==="counter"));
  const glass={...HERO_MAP.dongzhuo,stats:{...HERO_MAP.dongzhuo.stats,troops:1}};
  const thin=runBattle({playerFormation:squadOf("dongzhuo"),enemyFormation:squadOf("luzhi"),
    heroMap:{...HERO_MAP,dongzhuo:glass},maxRounds:1});
  assert(thin.events.some(e=>e.actorName==="董卓" && e.type==="damage"));
  assert(!thin.events.some(e=>e.type==="self_cost"));
});

test("汉廷西凉","六名四星武将技能均能在真实对局触发",()=>{
  for(const id of ["hejin","liuhong","hetaihou","zhangrang","liru","niufu"]){
    const {events}=runBattle({playerFormation:squadOf(id,"guojia"),enemyFormation:squadOf("luzhi","zhangfei","sunquan"),
      heroMap:{...HERO_MAP,[id]:forceSkill(id)},maxRounds:3,seed:7});
    const name=HERO_MAP[id].skill.name;
    const effect=events.find(e=>e.skillName===name && ["status_apply","damage","heal"].includes(e.type));
    assert(effect,name);
    if(id==="hetaihou") assert(events.some(e=>e.type==="heal" && e.amount>0));
    if(id==="zhangrang") assertEqual(effect.field,"nextDealPenalty");
    if(id==="liuhong") assertEqual(effect.field,"nextDealBonus");
    if(id==="liru") assertEqual(effect.powerType,"intellect");
  }
});

test("觉醒","全武将逐阶扣费、成长追溯、概率与被动倍率、封顶保护",()=>{
  const costs = {3:[40,60,80],4:[20,30,50,60],5:[10,20,30,40,50]};
  for (const {id, stars} of HEROES) {
    let data = normalizeTraining({owned:[id], gear:{}, shards:{[id]:500}, ranks:{[id]:{level:60,skill:10}}});
    assertEqual(data.ranks[id].tier,0);
    for (const cost of costs[stars]) {
      const old = trainingMap(data)[id];
      const next = upgrade(data,id,"tier");
      assertEqual(data.shards[id]-next.shards[id],cost);
      const h = trainingMap(next)[id];
      assertEqual(h.tier,old.tier+1);
      for (const k of Object.keys(STATS)) assert(h.stats[k]>old.stats[k],id+k);
      if (h.skill.type==="passive") assert(h.skill.bonusRatio>old.skill.bonusRatio);
      else {
        if (h.skill.triggerOnDeath && h.skill.chance == null) assertEqual(h.skill.kind,"duan_chang");
        else assertEqual(Math.round(h.skill.chance*100),Math.round(HERO_MAP[id].skill.chance*100)+(h.tier>=3?10:0));
        if(h.tier<=2) for(const k of Object.keys(h.skill).filter(k=>/[Mm]ultiplier$|Ratio$/.test(k)&&k!=="selfCostRatio"))
          assert(h.skill[k]>old.skill[k],id+k);
      }
      data = normalizeTraining(JSON.parse(JSON.stringify(next)));
    }
    assertEqual(upgrade(data,id,"tier"),data);
  }
});

test("觉醒","碎片和归属不可混用，异常阶位归一",()=>{
  const data=normalizeTraining({owned:["guanyu"],shards:{guanyu:9,zhangfei:500},ranks:{yellowchief:{tier:5},luzhi:{tier:-1}}});
  for(const id of ["guanyu","zhangfei","missing"]) assertEqual(upgrade(data,id,"tier"),data);
  assertEqual(data.ranks.yellowchief.tier,3);
  assertEqual(data.ranks.luzhi.tier,0);
});

test("觉醒","四阶副将只在首回合强制触发，三阶按概率判定",()=>{
  for(const tier of [3,4]){
    const team=squadOf("sunquan");
    team.starters[0].deputyIds=["hejin","luzhi","zhangrang"];
    const map={...HERO_MAP};
    for(const id of team.starters[0].deputyIds){
      map[id]=trainedHero(id,{level:1,skill:1,tier});
      map[id].skill.chance=0;
    }
    const {events}=runBattle({playerFormation:team,enemyFormation:squadOf("huangfusong"),heroMap:map,maxRounds:2});
    const cast=events.filter(e=>e.type==="skill_trigger" && e.actorName==="孙权");
    assertEqual(cast.length,tier===4?3:0);
    assert(cast.every(e=>e.round===1));
  }
});

for(const {id,name,stars} of HEROES){
  if(stars!==5) continue;
  test("五阶",name+" · 专属机制",()=>{
    const hero=trainedHero(id,{level:1,skill:1,tier:5});
    const foe={...HERO_MAP.luzhi,stats:{might:90,intellect:50,command:10,troops:3000},
      skill:{...HERO_MAP.luzhi.skill,chance:0}};
    if(id==="guanyu" || id==="simayi") foe.stats.troops=1;
    if(id==="dongzhuo") Object.assign(foe.stats,{command:200,might:1250});
    if(id==="caiwenji") hero.stats.troops=1;
    if(id==="huanggai") hero.skill.chainChance=0;
    const {events}=runBattle({playerFormation:squadOf(id,"huangfusong"),enemyFormation:squadOf("luzhi","sunquan"),
      heroMap:{...HERO_MAP,[id]:hero},enemyHeroMap:{...HERO_MAP,luzhi:foe},maxRounds:1});
    const own=events.filter(e=>e.actorName===name && e.skillName===hero.skill.name);
    const count=(type,field)=>own.filter(e=>e.type===type && (!field || e.field===field)).length;
    const checks={
      huangyueying:()=>count("damage")>=6 && count("status_apply","nextDealBonus")===1,
      ganning:()=>count("damage")===2 && events.filter(e=>e.stat==="command" && e.delta<0).length===2,
      luxun:()=>count("damage")>=5 && count("damage")<=9,
      zhangliao:()=>count("status_apply","nextDealPenalty")===2 && count("status_apply","nextDealBonus")===1 &&
        events.filter(e=>e.stat==="might" && e.delta<0).length===2,
      simayi:()=>events.some(e=>e.stat==="intellect" && e.delta>0 && e.skillName==="天命"),
      caopi:()=>count("damage")===2 && events.filter(e=>e.type==="skill_seal" && e.active).length===2,
      caiwenji:()=>count("damage")===1 && events.some(e=>e.type==="skill_seal" && e.all && e.permanent),
      zhenji:()=>own.some(e=>e.type==="status_apply" && e.targetId==="player-starter-1"),
      daqiao:()=>events.some(e=>e.type==="seal" && e.remaining===2),
      xiaoqiao:()=>own.some(e=>e.prevented) && events.some(e=>e.type==="fragrance" && e.active),
      yuanshao:()=>count("damage")===2,
      diaochan:()=>events.filter(e=>e.source==="duel").length===2,
      guanyu:()=>count("damage")===2,
      zhangfei:()=>count("damage")===4,
      zhugeliang:()=>count("status_apply","nextDealPenalty")===2,
      dianwei:()=>count("status_apply","nextTakenReduction")===1,
      zhaoyun:()=>count("status_apply","nextTakenReduction")===2,
      zhouyu:()=>count("status_apply","nextDealPenalty")===2,
      huanggai:()=>count("skill_trigger")===2,
      liubei:()=>count("heal")===2,
      guojia:()=>count("status_apply","nextDealBonus")===1,
      xiahoudun:()=>count("status_apply","nextDealPenalty")===1,
      caocao:()=>count("status_apply","nextTakenReduction")===1,
      sunquan:()=>count("status_apply","nextTakenReduction")===1,
      zhangjiao:()=>count("damage")===2 && own.some(e=>e.dodged),
      dongzhuo:()=>!events.some(e=>e.type==="self_cost") && events.some(e=>e.actorName===name && e.rawDamage>hero.stats.might*1.6)
    };
    assert(checks[id](),JSON.stringify(events.filter(e=>e.type==="damage" || e.type==="status_apply")));
  });
}

test("离间","按形象限制目标，五阶解除限制，互攻取施法者智力",()=>{
  function duel(tier,...ids){
    const hero=trainedHero("diaochan",{level:10,skill:1,tier});
    const {events}=runBattle({playerFormation:squadOf("diaochan"),enemyFormation:squadOf(...ids),
      heroMap:{...HERO_MAP,diaochan:hero},maxRounds:1});
    const hits=events.filter(e=>e.source==="duel");
    for(const e of hits) assertEqual(e.effectivePower,hero.stats.intellect);
    if(hits.length) assertEqual(hits[0].actorId,hits[1].targetId);
    return hits.length;
  }
  assertEqual(duel(4,"panfeng","hanchief"),2);
  assertEqual(duel(4,"panfeng","liuxie"),0);
  assertEqual(duel(5,"dongbai","liuxie"),2);
  assertEqual(duel(5,"panfeng"),0);
});
test("混乱","五阶乱击与离间可造成友军普攻，四阶均不可",()=>{
  for(const id of ["yuanshao","diaochan"]){
    for(const tier of [4,5]){
      let found=false;
      for(let seed=1;seed<=100 && !found;seed++){
        const hero=trainedHero(id,{level:20,skill:1,tier});
        const {events}=runBattle({playerFormation:squadOf(id),enemyFormation:squadOf("panfeng","hanchief"),
          heroMap:{...HERO_MAP,[id]:hero},maxRounds:1,seed});
        if(tier===4) assert(!events.some(e=>e.type==="confusion"));
        found=events.some(e=>e.type==="attack_action" && e.source==="normal" &&
          e.actorId.startsWith("enemy") && e.targetId.startsWith("enemy") && e.actorId!==e.targetId);
      }
      assertEqual(found,tier===5);
    }
  }
});

function queensBattle(id, foe, tier, rounds=1, enemyTier=0) {
  const h=trainedHero(id,{level:1,skill:1,tier});
  h.skill.chance=0;
  if(id==="zhenji") h.skill.chainChance=1;
  const enemy=trainedHero(foe,{level:1,skill:1,tier:enemyTier});
  enemy.skill.chance=1;
  enemy.stats.command=10;
  enemy.stats.troops=9999;
  return runBattle({playerFormation:squadOf(id),enemyFormation:squadOf(foe),
    heroMap:{[id]:h},enemyHeroMap:{[foe]:enemy},maxRounds:rounds}).events;
}

test("洛神","连发最多三次，仅下一击消耗叠加增伤",()=>{
  const events=queensBattle("zhenji","hanchief",4,2);
  const hits=events.filter(e=>e.type==="damage" && e.actorName==="甄姬");
  const buffs=events.filter(e=>e.type==="status_apply" && e.skillName==="洛神");
  assertEqual(buffs.length,3);
  assertEqual(hits[0].dealBonus,buffs[2].value);
  assertEqual(hits[1].dealBonus,0);
});
test("国色","四阶跳过一次、五阶跳过两次，之后恢复行动",()=>{
  for(const tier of [4,5]){
    const events=queensBattle("daqiao","hanchief",tier,3);
    assertEqual(events.filter(e=>e.skipped).length,tier-3);
    assertEqual(events.find(e=>e.type==="attack_action" && e.actorName==="汉军统领").round,tier-2);
  }
});
test("天香","拦截国色且不被封锁，反击后只消耗一次易伤",()=>{
  const events=queensBattle("daqiao","xiaoqiao",5,2,5);
  assert(!events.some(e=>e.type==="seal"));
  assert(events.some(e=>e.prevented));
  assert(events.some(e=>e.type==="fragrance" && !e.active));
  assert(events.some(e=>e.actorName==="小乔" && e.type==="attack_action"));
});
test("天香","首回合只免疫咆哮的一段，不引发递归",()=>{
  const events=queensBattle("xiaoqiao","zhangfei",4);
  assertEqual(events.filter(e=>e.prevented).length,1);
  assertEqual(events.filter(e=>e.type==="damage" && e.targetName==="小乔").length,2);
});

test("缘分","全图鉴星级数量、目标和预留项",()=>{
  const future = new Set(["严颜","庞统","许褚","曹昂","荀彧","夏侯渊","孙策","孙坚","吕布","曹植","黄忠","马超"]);
  for(const {id,stars} of HEROES){
    const bonds = BONDS[id] || [];
    assertEqual(bonds.length, stars===5?6:stars===4?4:3);
    assertEqual(new Set(bonds.map(b=>b.title)).size, bonds.length);
    for(const b of bonds){
      assert(b.stat in STATS);
      if (b.equipment) {
        assert(b.gear?.name);
        assertEqual(!b.gear.key, future.has(b.gear.name), b.gear.name);
      } else {
        assert(b.partners.length >= 1);
        assert(!b.partners.some(p => p.key === id));
        for (const partner of b.partners) assertEqual(!partner.key, future.has(partner.name), partner.name);
      }
    }
  }
});

test("缘分","同阵副将和后备、同名装备、卸下与换人，战斗与面板一致",()=>{
  const data=normalizeTraining({owned:["guanyu","liubei","zhangfei","caocao"],gear:{
    weapon3:{level:1}, "weapon3-2":{level:2}
  }});
  const worn=equip(data,"guanyu","weapon3-2");
  const map=trainingMap(worn);
  const team=squadOf("guanyu","zhangfei");
  team.starters[0].deputyIds=["liubei"];
  team.reserves=[{mainId:"caocao",deputyIds:[]}];
  const view=resolveBonds(map.guanyu,formationIds(team));
  assertEqual(view.totals.might,15);
  assertEqual(view.totals.command,9);
  assertEqual(view.totals.troops,15);
  const before=map.guanyu.stats.might;
  for(let i=0;i<2;i++){
    const result=runBattle({playerFormation:team,enemyFormation:squadOf("guanyu"),heroMap:map,enemyHeroMap:HERO_MAP,maxRounds:1});
    assertEqual(result.initialUnits[0].might,Math.round(before*1.15));
    assertEqual(result.initialUnits[0].command,view.stats.command);
    assertEqual(result.initialUnits.at(-1).might,HERO_MAP.guanyu.stats.might);
  }
  assertEqual(map.guanyu.stats.might,before);
  team.starters[0].deputyIds=[];
  const afterDrop=resolveBonds(map.guanyu,formationIds(team));
  assertEqual(afterDrop.totals.might,15);
  assertEqual(afterDrop.totals.command,9);
  assertEqual(afterDrop.totals.troops || 0, 0);
  const transferred=trainingMap(equip(worn,"caocao","weapon3-2"));
  assertEqual(resolveBonds(transferred.guanyu,formationIds(team)).totals.might || 0, 0);
  const kept=trainingMap(worn);
  assertEqual(resolveBonds(kept.guanyu,formationIds(team)).totals.might, 15);
  assert(!resolveBonds(map.guanyu,new Set(["liubei"])).totals.troops);
});

test("奇才与连营", "基础和五阶段数上下界，奇才按波次命中全体，连营锁定一人", () => {
  for (const [id,tier,min,max] of [["huangyueying",0,2,5],["huangyueying",5,3,6],["luxun",0,2,8],["luxun",5,5,9]]) {
    const hero = trainedHero(id,{level:1,skill:1,tier});
    hero.skill.chance = 1;
    assertEqual(rollHits(hero.skill,{next:()=>0}),min);
    assertEqual(rollHits(hero.skill,{next:()=>0.99999}),max);
    const {events} = runBattle({playerFormation:squadOf(id),enemyFormation:squadOf("sunquan","huangfusong"),
      heroMap:{...HERO_MAP,[id]:hero},maxRounds:1});
    const cast = events.find(e=>e.type==="skill_trigger" && e.skillId===hero.skill.id);
    const hits = events.filter(e=>e.type==="damage" && e.skillName===hero.skill.name);
    const targets = new Set(hits.map(e=>e.targetId));
    assertEqual(targets.size,id==="luxun"?1:2);
    for (const target of targets) assertEqual(hits.filter(e=>e.targetId===target).length,cast.totalHits);
    if (id==="huangyueying") {
      const bonus = events.findIndex(e=>e.type==="status_apply" && e.skillName==="奇才");
      assert(tier===5 ? bonus>events.indexOf(hits.at(-1)) : bonus===-1);
    }
  }
});

test("奇袭与突袭", "奇袭单体降统后恢复，突袭跨轮叠加且偷取总量守恒", () => {
  for (const id of ["ganning","zhangliao"]) {
    const hero = trainedHero(id,{level:1,skill:1,tier:id==="ganning"?0:5});
    hero.skill.chance = 1;
    const {events} = runBattle({playerFormation:squadOf(id),enemyFormation:squadOf("sunquan","huangfusong"),
      heroMap:{...HERO_MAP,[id]:hero},maxRounds:2});
    const changes = events.filter(e=>e.type==="stat_change");
    assertEqual(changes.reduce((n,e)=>n+e.delta,0),0);
    if (id==="ganning") {
      // 孙权首轮先动，第二轮晚于甘宁。两次奇袭之间没有行动，降统不叠加。
      assertEqual(events.filter(e=>e.type==="damage" && e.skillName==="奇袭").length,2);
      assertEqual(changes.length,2);
      assert(changes[0].delta<0 && changes[1].delta===-changes[0].delta);
    } else {
      const gains = changes.filter(e=>e.delta>0);
      assertEqual(gains.length,4);
      assertEqual(gains.at(-1).value, hero.stats.might + gains.reduce((n,e)=>n+e.delta,0));
    }
  }
});

test("天命", "行动后治疗不溢出，双方阵亡均叠加智力", () => {
  const fate = trainedHero("simayi",{level:1,skill:1,tier:5});
  const weak = {...HERO_MAP.luzhi,stats:{might:1,intellect:1,command:1,troops:1}};
  const map = {...HERO_MAP,simayi:fate,luzhi:weak};
  const {events} = runBattle({playerFormation:squadOf("simayi","luzhi"),enemyFormation:squadOf("luzhi","guanyu"),
    heroMap:map,enemyHeroMap:map,maxRounds:5});
  const boosts = events.filter(e=>e.stat==="intellect" && e.skillName==="天命");
  assert(boosts.length>=2);
  assertEqual(boosts[1].value, fate.stats.intellect + 2*Math.round(fate.stats.intellect*0.1));
  const heals = events.filter(e=>e.type==="heal" && e.skillName==="天命");
  assert(heals.length>0 && heals.every(e=>e.hp<=e.maxHp && e.amount<=Math.round(e.maxHp*fate.skill.bonusRatio)));
});

test("多段伤害","奇才每名受击者最多卖血一次，连营只触发一次刚烈",()=>{
  for (const id of ["huangyueying","luxun"]) {
    const hero=trainedHero(id,{level:1,skill:1,tier:5});
    const map={...HERO_MAP,[id]:hero,xiahoudun:forceSkill("xiahoudun"),weichief:forceSkill("weichief")};
    const {events}=runBattle({playerFormation:squadOf(id),enemyFormation:squadOf("xiahoudun","weichief"),
      heroMap:map,maxRounds:1});
    const hits=events.filter(e=>e.type==="damage" && e.skillName===hero.skill.name);
    assert(hits.length>=5);
    const last=events.indexOf(hits.at(-1));
    const responses=events.slice(0,last+1).filter(e=>e.type==="skill_trigger" && e.skillType==="counter");
    assertEqual(responses.length,id==="luxun"?1:2);
    assertEqual(new Set(responses.map(e=>e.actorId)).size,responses.length);
  }
});

test("放逐","连营触发放逐，余段继续，下一次行动只能普攻，再下一次恢复技能",()=>{
  const luxun=forceSkill("luxun");
  const {events}=runBattle({playerFormation:squadOf("luxun"),enemyFormation:squadOf("caopi"),maxRounds:3,
    heroMap:{...HERO_MAP,luxun,caopi:forceSkill("caopi",0)}});
  // 无封印对照组的三次攻击均为连营。
  assertEqual(events.filter(e=>e.skillId==="lian_ying").length,3);
  const caopi=trainedHero("caopi",{level:1,skill:1,tier:4});
  caopi.skill.chance=0;
  const battle=runBattle({playerFormation:squadOf("luxun"),enemyFormation:squadOf("caopi"),maxRounds:3,
    heroMap:{...HERO_MAP,luxun,caopi}});
  const casts=battle.events.filter(e=>e.skillId==="lian_ying");
  assertEqual(casts.length,2);
  assertEqual(casts[1].round,3);
  assertEqual(battle.events.filter(e=>e.skillId==="fang_zhu").length,1);
  assertEqual(battle.events.filter(e=>e.round===1 && e.type==="damage" && e.skillName==="连营").length,casts[0].totalHits);
  assert(battle.events.some(e=>e.round===2 && e.actorName==="陆逊" && e.source==="normal"));
  assert(battle.events.some(e=>e.round===2 && e.type==="skill_seal" && !e.active));
});

test("断肠","阵亡反击优先击杀者，封印副将，五阶额外移除入场被动",()=>{
  for(const tier of [0,5]){
    const cai=trainedHero("caiwenji",{level:1,skill:1,tier});
    cai.stats.troops=1;
    const playerFormation=squadOf("sunquan");
    playerFormation.starters[0].deputyIds=["guanping"];
    const result=runBattle({playerFormation,enemyFormation:squadOf("caiwenji","shuchief"),
      heroMap:{...HERO_MAP,caiwenji:cai,guanping:forceSkill("guanping")},maxRounds:3});
    const seals=result.events.filter(e=>e.type==="skill_seal");
    assertEqual(seals.length,1);
    assert(seals[0].permanent && seals[0].targetId==="player-starter-0");
    assertEqual(seals[0].all,tier===5);
    assertEqual(result.events.filter(e=>e.skillId==="long_yin").length,1);
    const unit=result.finalUnits.find(u=>u.heroId==="sunquan");
    assertEqual(unit.command===unit.baseStats.command,tier===5);
    assert(result.events.some(e=>e.type==="damage" && e.skillName==="断肠" && e.powerType==="intellect"));
  }
});
