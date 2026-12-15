import { test, assert, assertEqual } from "./runner.js";
import { normalizeTraining } from "../src/core/training.js";
import { staminaAt, RECOVERY_MS } from "../src/core/stamina.js";
import { beginStage, settleBattle, PROLOGUE, BOSS, HARD_ELITE, HARD_BOSS } from "../src/core/stages.js";

const initial = () => normalizeTraining({gear:{}, owned:[], stages:{[BOSS]:{cleared:true}}});
const t = 1700000000000;

test("体力","新档旧档均满体力，普通和困难独立扣费，未满两分钟的进度保留",()=>{
  assertEqual(normalizeTraining().stamina.value,200);
  const start=initial();
  assertEqual(start.stamina.value,200);
  const first=beginStage(start,PROLOGUE,"day",t);
  assertEqual(first.stamina.value,195);
  assert(beginStage(first,PROLOGUE,"day",t)===first);
  const win=normalizeTraining(settleBattle(first,"player",PROLOGUE).next);
  assertEqual(win.stamina.value,195);
  const hard=beginStage(win,HARD_BOSS,"day",t+119999);
  assertEqual(hard.stamina.value,185);
  const won=settleBattle(hard,"player",HARD_BOSS).next;
  assertEqual(staminaAt(won.stamina,t+120000).value,186);
  assertEqual(staminaAt(won.stamina,t+360001).value,188);
  assertEqual(staminaAt(won.stamina,t-1).value,185);
  assertEqual(staminaAt(won.stamina,t+99999999).value,200);
  const later=beginStage(won,HARD_ELITE,"later",t+99999999);
  assertEqual(later.stamina.at,t+99999999);
  assertEqual(later.stamina.value,190);
});

test("体力","不足不扣次数，刚好恢复至门槛时可开战，跨日无额外恢复",()=>{
  for(const key of [PROLOGUE,HARD_ELITE,HARD_BOSS]){
    const cost=key===PROLOGUE?5:10;
    const d=normalizeTraining({...initial(),stamina:{value:0,at:t}});
    const ready=t+cost*RECOVERY_MS;
    assert(beginStage(d,key,"tomorrow",ready-1)===d);
    const battle=beginStage(d,key,"tomorrow",ready);
    assertEqual(battle.stamina.value,0);
    assertEqual(battle.stages[key].attempts,1);
    assertEqual(normalizeTraining(settleBattle(battle,"player",key).next).stamina.value,0);
  }
});

test("体力","失败、平局和中途重载退体力不退次数，不可重复退款，自由战斗不扣",()=>{
  const d={...initial(),stamina:{value:36,at:t}};
  const battle=beginStage(d,HARD_ELITE,"day",t+5000);
  for(const state of [settleBattle(battle,"enemy",HARD_ELITE).next,
      settleBattle(battle,"draw",HARD_ELITE).next, normalizeTraining(JSON.parse(JSON.stringify(battle)))]){
    assertEqual(state.stamina.value,36);
    assertEqual(state.stamina.at,t);
    assertEqual(state.stages[HARD_ELITE].attempts,1);
    assertEqual(normalizeTraining(state).stamina.value,36);
    assertEqual(settleBattle(state,"enemy",HARD_ELITE).next.stamina.value,36);
    assertEqual(staminaAt(state.stamina,t+120000).value,37);
  }
  assertEqual(settleBattle(d,"player").next.stamina.value,36);
});
