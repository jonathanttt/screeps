# 換位聯賽　守住礦線，能否多賺一輪？

[雙局同步回放](https://jonathanttt.github.io/screeps/v22/league/) · [V22 長局基準](../v22/) · [公開對手調查](opponents.md) · [三個席位如何驗證](engine/README.md)

把「打贏」拆成兩次可重複的挑戰。先讓新策略在訓練圖找出缺點，確定版本後，對手、參賽程式與兩輪地圖全部鎖定。換位消除一部分出生點優勢。一局的傷亡、運回能源及最終建設進度放在一起看，能分辨軍事優勢有沒有變成經濟優勢。

## 誰跟誰打

1. **十張歷史圖**　從 [V22 的 30 場](../v22/protocol.md)裡取 V21.O、V21.P、V22 的 70,000 tick 平均發展分最高者作為衛冕者，同分看末 20,000 tick 收入。三者在歷史實驗都使用候選席。
2. **兩張篩選圖**　每套候選各與早期領先的 O 換位跑 10,000 tick，第三席是 Counter+。每圖先把兩場的每方分數平均，再算候選減去兩個對手中較高的分數。兩圖平均差最大者進入正賽。同分先看最差一圖，再按代號。這兩張可用來改程式，分數不列入正賽。
3. **兩輪新圖**　同一份決賽程式對同一位衛冕者，每輪三張不同圖，各換位兩場，每場 20,000 tick。每輪至少兩圖的換位均分同時贏過兩個對手，且三圖平均也要同時領先。無論首輪勝敗，都打完第二輪。兩輪都過才記為連勝。末 5,000 tick 收入另判，未超過雙方就不能說經濟續航也贏。
4. **八張保留圖**　保留給後續反制實驗。原始[抽籤](draw.json)將四個集合分開。比賽過程不讀新圖來調參。舊 AI 與 Counter+ 都是本專案的腳本。公開 AI 的[相容性檢查](public/)不列為對戰。

## 哪個改動會影響哪個數字

| 候選 | 對照 | 改變 | 先驗證 |
|---|---|---|---|
| A | P | 700 能源容量、能邊射邊補的護衛、有限度保留軍費 | 孵出 HEAL 後的戰損與交貨 |
| B | A | RCL 4 起提高到 1,000 容量，成熟礦線可追加投資 | 何時真的孵出雙 HEAL，未觸發就沒有重兵結論 |
| C | A | 即使遠攻全毀仍能自救，保留倒數第二個 MOVE | 受傷後有無恢復、少補兵是否多交貨 |
| D | A | 依升級區空手率、到貨與庫存調整接班目標 | 升級工節省的孵化費能否抵掉少做的升級 |

[策略與造價](strategy/) · [換代預算](economy/) · [決賽判定](judge.cjs)

**實際操作**　正賽從官方事件逐 tick 計數。dual 是同一單位同 tick 同時有遠攻及治療事件，withdraw 再要求其移動使它離射擊目標的原位置更遠。support 是治療其他單位。netHpGained 僅加總接受治療且存活者當 tick 的淨增血，包含同時有其他治療的情形。這些都不額外加分。短局沒有逐 tick 計數，零星房間歷史只用來找錯。

**判讀限制**　G 為累計升級加流動能源，再加存活單位、孵化中單位與建築折算值的一半。這是發展分，沒有算消滅對手的直接獎勵。已支付的戰死成本不重扣。第三席不換位。主房有初始保護，主要衝突發生在外採。每局內部隨機事件可能不同，兩輪同勝也只涵蓋六張圖、同一批對手與 20,000 tick 時距。

## 重現流程

在 experiments/universal21a 中，按 [V22 方法](../v22/protocol.md)裝好引擎並產出 summary.json，以下例子每次開兩個本機工作程序。程式會先驗證各批次策略雜湊，遇到既有完整結果會重用。

```sh
node --test league/*.test.cjs league/engine/*.test.cjs league/strategy/*.test.cjs league/economy/*.test.cjs
node league/arena.cjs train A,B O 2 39810
node league/arena.cjs train C O 2 39822
node league/arena.cjs train D O 2 39824
node league/select.cjs 2 39830
node league/publish.cjs ../../../pages-frontier
```

[對手池與互相找弱點的研究](https://deepmind.google/blog/alphastar-grandmaster-level-in-starcraft-ii-using-multi-agent-reinforcement-learning/)提供了實驗設計的參考。本聯賽用一般程式控制單位、排程、計分及選拔，沒有訓練神經網路。
