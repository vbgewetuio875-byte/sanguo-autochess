import { test, assert, assertEqual } from "./runner.js";
import { normalizeTraining, trainingMap } from "../src/core/training.js";
import { recruit, FREE_INTERVAL } from "../src/core/recruit.js";
import { HEROES, HERO_MAP } from "../src/core/heroes.js";

const fixed = value => ({ next: () => value });
const stars = draw => HERO_MAP[draw.id].stars;

test("招募", "全员旧档保留，重复得到本人碎片，银两不影响元宝保底", () => {
  const full = normalizeTraining({ pity4: 9, pity5: 70 });
  assertEqual(full.owned.length, HEROES.length);
  const { state } = recruit(full, "silver", 1, 0, fixed(0));
  assertEqual(state.silver, 4000);
  assertEqual(state.shards.yellowchief, 10);
  assertEqual(full.shards.yellowchief, 0);
  assertEqual(state.pity4, 9);
  assertEqual(state.pity5, 70);
  assertEqual(stars(recruit(state, "silver", 1, 0, fixed(0.999)).draws[0]), 4);
});

test("招募", "余额不足和非法次数不抽取", () => {
  const data = normalizeTraining({ silver: 999, yuanbao: 899 });
  for (const [method, n] of [["silver",1], ["yuanbao",10], ["free",10], ["yuanbao",2], ["other",1]]) {
    assert(recruit(data, method, n, 1) === null);
  }
});

test("招募", "十连先入队再分解，第十次四星，读档保留", () => {
  const data = normalizeTraining({ owned: [], yuanbao: 900 });
  const { state, draws } = recruit(data, "yuanbao", 10, 1, fixed(0));
  const saved = normalizeTraining(JSON.parse(JSON.stringify(state)));
  assertEqual(saved.yuanbao, 0);
  assertEqual(draws.length, 10);
  assert(!draws[0].duplicate && draws[1].duplicate);
  assertEqual(saved.shards.yellowchief, 80);
  assertEqual(stars(draws[9]), 4);
  assert(trainingMap(saved).luzhi);
  assertEqual(saved.pity4, 0);
  assertEqual(saved.pity5, 10);
});

test("招募", "免费单抽共用保底，精确到24小时恢复，不叠加", () => {
  const data = normalizeTraining({ pity4: 9 });
  const first = normalizeTraining(recruit(data, "free", 1, 100, fixed(0)).state);
  assertEqual(first.freeAt, 100 + FREE_INTERVAL);
  assertEqual(first.pity4, 0);
  assertEqual(first.pity5, 1);
  assertEqual(first.yuanbao, 0);
  assert(!recruit(first, "free", 1, first.freeAt - 1));
  const next = recruit(first, "free", 1, first.freeAt + FREE_INTERVAL, fixed(0));
  assertEqual(next.state.freeAt, first.freeAt + 2 * FREE_INTERVAL);
  assert(recruit(first, "free", 1, first.freeAt, fixed(0)));
});

test("招募", "提前获得四星或五星只重置对应保底", () => {
  const data = normalizeTraining({ yuanbao: 200, pity4: 5, pity5: 30 });
  const a = recruit(data, "yuanbao", 1, 1, fixed(0.98)).state;
  assertEqual(a.yuanbao, 100);
  assertEqual(a.pity4, 6);
  assertEqual(a.pity5, 0);
  const b = recruit(a, "yuanbao", 1, 1, fixed(0.85)).state;
  assertEqual(b.pity4, 0);
  assertEqual(b.pity5, 1);
});

test("招募", "连续八次十连，两档冲突时第79抽四星、第80抽五星", () => {
  let data = normalizeTraining({ yuanbao: 7200 });
  for (let i = 1; i <= 8; i++) {
    const { state, draws } = recruit(data, "yuanbao", 10, 1, fixed(0));
    assertEqual(stars(draws[9]), i === 8 ? 5 : 4);
    if (i === 8) assertEqual(stars(draws[8]), 4);
    data = normalizeTraining(state);
  }
  assertEqual(data.pity4, 1);
  assertEqual(data.pity5, 0);
});

test("招募", "十连中途五星后继续累计", () => {
  const data = normalizeTraining({ yuanbao: 900, pity5: 77 });
  const { state, draws } = recruit(data, "yuanbao", 10, 1, fixed(0));
  assertEqual(stars(draws[2]), 5);
  assertEqual(state.pity5, 7);
  assertEqual(state.pity4, 0);
});

test("招募", "双池四星同概率，张曼成首次获得、重复分解及保底", () => {
  const d = normalizeTraining({owned:["luzhi"], gear:{}, yuanbao:100});
  assertEqual(HEROES.filter(h => h.stars === 4).length, 20);
  const pick = () => { const rolls = [0.9,1.5/20]; return { next: () => rolls.shift() }; };
  for (const method of ["silver","yuanbao"]) {
    const result = recruit(d,method,1,0,pick());
    assertEqual(result.draws[0].id,"zhangmancheng");
    assert(!result.draws[0].duplicate);
    const saved = normalizeTraining(result.state);
    assertEqual(trainingMap(saved).zhangmancheng.stars,4);
    const repeat = recruit(saved,"silver",1,0,pick());
    assertEqual(repeat.state.shards.zhangmancheng,10);
  }
  assertEqual(recruit({...d,pity4:9},"yuanbao",1,0,fixed(1.5/20)).draws[0].id,"zhangmancheng");
});

test("招募", "四位新四星双池可得，张角可由元宝五星保底抽出", () => {
  const d = normalizeTraining({ owned:[], gear:{}, yuanbao:100 });
  for (const id of ["zhangliang","zhangbao","zhujun","huangfusong"]) {
    const pool = HEROES.filter(h => h.stars === 4);
    for (const method of ["silver","yuanbao"]) {
      const values = [0.9,(pool.findIndex(h => h.id === id)+0.5)/pool.length];
      const r = recruit(d,method,1,0,{ next:() => values.shift() });
      assertEqual(r.draws[0].id,id);
      assert(!r.draws[0].duplicate);
    }
  }
  assertEqual(recruit({...d,pity5:79},"yuanbao",1,0,fiveStarPick("zhangjiao")).draws[0].id,"zhangjiao");
});

test("招募","汉廷西凉六名四星双池可得，董卓可由五星保底获得",()=>{
  const d=normalizeTraining({owned:[],gear:{},yuanbao:100});
  for(const id of ["hejin","liuhong","hetaihou","zhangrang","liru","niufu"]){
    const pool=HEROES.filter(h=>h.stars===4);
    for(const method of ["silver","yuanbao"]){
      const rolls=[0.9,(pool.findIndex(h=>h.id===id)+0.5)/pool.length];
      assertEqual(recruit(d,method,1,0,{next:()=>rolls.shift()}).draws[0].id,id);
    }
  }
  assertEqual(recruit({...d,pity5:79},"yuanbao",1,0,fiveStarPick("dongzhuo")).draws[0].id,"dongzhuo");
});

function fiveStarPick(id) {
  const pool = HEROES.filter(h => h.stars === 5);
  const index = pool.findIndex(h => h.id === id);
  assert(index >= 0);
  return fixed((index + 0.5) / pool.length);
}

test("招募", "新增五星均进入元宝保底池", () => {
  const d = normalizeTraining({owned:[],gear:{},yuanbao:100});
  for (const id of ["huangyueying","ganning","luxun","zhangliao","simayi","caopi","caiwenji"]) {
    assertEqual(recruit({...d,pity5:79},"yuanbao",1,0,fiveStarPick(id)).draws[0].id,id);
  }
});

test("招募","新三四星武将可由银两及元宝招募，重复时分解",()=>{
  const state = normalizeTraining({owned:[],gear:{},silver:5000,yuanbao:500});
  for(const id of ["guanping","lvlingqi","zhugezhan","liushan","shuchief","wuchief","weichief"]){
    const stars=HERO_MAP[id].stars;
    const pool=HEROES.filter(h=>h.stars===stars);
    const pick=()=>{
      const values=[stars===4?0.9:0.1,(pool.findIndex(h=>h.id===id)+0.5)/pool.length];
      return {next:()=>values.shift()};
    };
    const first=recruit(state,"silver",1,0,pick());
    assertEqual(first.draws[0].id,id);
    const second=recruit(first.state,"yuanbao",1,0,pick());
    assert(second.draws[0].duplicate);
    assertEqual(second.state.shards[id],10);
  }
});
