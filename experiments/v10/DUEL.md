# 不同策略同場對打

[資源競爭分支](https://github.com/jonathanttt/screeps/tree/3cf8b2d92c70b6e085fb4fb01c463191e0fd59b0/experiments/economy) 已有六種同策對照。這裡直接沿用該版本的 plan、routes、decision、runner 四份檔案，新增不同策略同場及換邊測試。只在本分支使用。參賽者起始各 300 能源，沒有武力攻擊。

從 experiments 執行。以下一個命令會依序跑兩次，第二次只換策略位置。參數是 種子-西北-東南、起始埠與 tick 上限。相同政策只跑一次。兩個埠須可用。

~~~sh
node --test v10/duel.test.cjs
node v10/duel.cjs 11989-rush-dynamic 28111 2500
node v10/score.cjs 11989-rush-dynamic 2500
~~~

可選 open（V9 自由）、center（V9 中央）、rush（提前投入預約）、avoid（一見競爭就離開）、split（中央與邊房各採一礦）、dynamic（根據兩個弱勢窗口或敵方預約撤出）、flow（自由選址加流場）、v10（自由選址加站點和流場）、v10center（強制中央加站點和流場）。部分策略需要自由選址能找到不同於中央的邊房。預設上限 70,000，雙方都達到 RCL 5 後結束，不延伸到 T50,000。不同上限有獨立輸出路徑。

## 怎麼讀勝負

- 兩局都完成才比較 RCL 5。先看每一局誰先到，再看同一策略是否換邊仍贏。score.cjs 的 ticksSaved 為同一起點第二種策略的 tick 減第一種策略的 tick，正數代表第一種較快。兩側平均可抵銷固定起點差異，不能排除策略與地形的交互作用。
- 短測只看最後一個共同取樣點。升級領先是第一種減第二種。centralHarvest 是 W2N2 的實際採礦量，centralTicks 只計中央預約，避免把轉場後的邊房預約誤算成中央。returned 是全遠房淨帶回量。轉場時點是下達撤出決策的 tick，重新建立供應還需要時間。
- 要拆開自己加速與壓制對手，另跑 B/B。固定同一側比較 A/B 的 A 與 B/B 的 B，算出自身改善。再對另一側比較 A/B 的 B 與 B/B 的 B，算出對手延遲。換邊重複。對手延遲加自身改善等於相對領先變化。只看 A/B 和 B/A 無法辨識這兩項。
- 建議優先做 11989-v10center-rush 與 11989-rush-rush，觀察物流能否扭轉首次預約和長期占有。再換種子 59366、41019。不要將同一局的兩側視為獨立樣本。
