# Drum Studio 施工單位 3D / 2D 放樣系統 (`drumstudio-construction`)

本專案獨立管理 Drum Studio（實測 `5.90 m × 3.60 m × 2.90 m` / `6.42 坪`）的現場施工放樣圖，與原設計提案專案 `drumstudio` 完全分離。後續所有施工點位調整、水電插座修改與現場勘查更新皆於此專案維護。

## GitHub Pages 公開連結

- **施工放樣總覽（複製各工種連結）**：https://sp4x87pkpk.github.io/drumstudio-construction/
- **01 油漆工程**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-paint.html
- **02 水電與軌道燈**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-electrical.html
- **03 冷氣工程**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-ac.html
- **04 天花板吸音板**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-ceiling-acoustic.html
- **05 牆面吸音板**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-wall-acoustic.html
- **06 地板工程**：https://sp4x87pkpk.github.io/drumstudio-construction/trade-floor.html

## 檔案架構

- `construction-data.js`：全室幾何座標與五大工種規格單一資料源（修改此檔即全站同步）
- `construction-engine.js`：共用 Three.js 3D 檢視器與 SVG 2D 正投影放樣圖引擎
- `construction-style.css`：桌面／手機自適應工程圖介面樣式
- `index.html`：施工放樣總覽首頁
- `trade-*.html`：五大工種獨立入口頁
