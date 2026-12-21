# 美术制作记录

## 首页玩法图标

[assets/modes.png](../assets/modes.png) 是用内置 ImageGen 生成的透明图集，未使用命令行图像生成服务。为减少包体，将原图等比缩小并压缩成 480 × 480 的透明 PNG。运行时按四个象限分别绘制经典闯关、偏旁拼字、接下句和飞花令。

原始提示词

```text
Use case: stylized-concept
Create one single, square production-ready transparent PNG sprite atlas for an original premium Chinese classical poetry puzzle mobile game. It contains FOUR separate lush painterly object illustrations, arranged in an EXACT 2x2 quadrant grid, no lines and no labeling, no frames or circles, no buttons. Each object cluster must float independently with true transparent alpha around its entire silhouette. All four same visual weight, centered in their own square quadrants, ample empty margins, fully isolated and far apart. Each object fills 78% of its own quadrant. Strictly no visual elements crossing the center lines.
Visual style: exquisite polished gouache and fine Chinese brush and ink with clean bold readable forms for game UI, strong light and dark, subtle contact shading, ivory, rich turquoise jade, azurite, cinnabar vermilion and glowing golden edges. Elegant authentic ancient Chinese scholar objects, boutique illustration quality. Full and dimensional with a striking silhouette, readable even at small size. Absolutely no text anywhere, no characters, no symbols, no numerals, no stamps, no lettering, no watermark.
Top left quadrant: a wide partially unrolled cream Chinese landscape painting handscroll with dark jade cylinder handles and ornate gold ends, painted tiny expressive teal mountains and vermilion sun on the parchment, red silk tie trailing.
Top right quadrant: a small stack of solid square ivory and jade carved Chinese puzzle tiles with golden edges, the front one standing tilted with a sculpted golden ginkgo leaf motif, small red tassel. No letters.
Bottom left quadrant: a lovely elegant jet black wet calligraphy brush with bamboo and gold handle resting diagonally against a dark carved inkstone, next to a partly open little ivory paper notebook with jade cover, dynamic silhouette.
Bottom right quadrant: a dainty branch of blooming vivid red and light pink Chinese plum blossoms with a few turquoise leaves and loose petals in a delicate slender pale celadon porcelain vase, golden trim.
Use a completely transparent background. No grids, no underlines, no scenery or atmospheric backdrop, no large cast shadows, no connecting objects.
```

## 山水背景

两幅图均使用内置 ImageGen 生成，未使用命令行图像生成服务。先绘制横版，再用横版原图作为竖版的构图和风格参考。项目内保留压缩后的 JPEG。游戏中的汉字、印章、按钮和字盘由程序单独绘制。

## 横版

[assets/wide.jpg](../assets/wide.jpg) · 1536 × 1024

原始提示词

```text
Use case: illustration-story. Asset type: wide edge-to-edge background illustration for an elegant ancient Chinese poetry game, pure scenery only. Generate a beautiful detailed horizontal 3:2 landscape scroll painting, wider than tall. High-end Chinese traditional blue-green shanshui landscape watercolour and ink on softly luminous warm ivory xuan paper, subtle tactile granulation in the sky and mist, fine expressive organic brushwork. A serene wide river valley in early autumn. Layers of gently fading, monumental jade teal and smoky blue-green rocky mountain peaks in soft luminous mist along BOTH sides of the image, fine ink pines clinging to high precipices. The central 42% vertical strip, from top all the way to the bottom, must remain very light open warm ivory sky, white mist and still pale water, reserved empty breathing space, no focal subjects there. In the upper LEFT part of the sky at x=21%, y=24%, one distinct perfectly round vermilion red-orange sun with delicate watercolor texture above the misty peaks, with a small flock of distant dark flying birds. On the RIGHT bank halfway up the image, an exquisite small ancient open Chinese pavilion with beautifully curved dark tiled roof nestled among some glowing red-orange maple trees. A twisting dramatic ink pine frames the outer right. In the LOWER LEFT area near x=19%, y=82%, a tiny lone scholar in a conical hat stands in a single slender wooden boat on the smooth pearl green lake, its faint rippling reflection. Dark detailed natural rocks and vivid vermilion red maple branches frame the extreme lower corners only. Warm ivory paper sky occupies the top third. Exquisite elegant refined negative space, luminous light, graceful tranquil poetic atmosphere, distinct depth, rich saturated mineral malachite greens against atmospheric pale sage and cream, restrained warm cinnabar accents. Meticulously finished original hand painted Chinese art. No text, no lettering or Chinese characters, NO seals, no calligraphy, no borders, no interface, no grid, no graphic design, no cards. Full bleed.
```

## 竖版

[assets/mobile.jpg](../assets/mobile.jpg) · 860 × 1828

原始提示词

```text
Use case: compositing. Create a new extremely tall portrait 9:19.5 mobile game background painting, a vertical adaptation of the reference Chinese ink landscape. Full-bleed, around 1024x2176px. Maintain the reference exact exquisite hand painted style, texture, warm light ivory paper color and saturated mineral blue-green colors. Recompose for a tall and thin portrait phone screen. Keep the top 11% light empty textured cream paper. One small vermilion orange sun at upper LEFT x=18%, y=19%, flock of distant birds near it. Vertically climbing layers of misty beautiful jade mountains along the left and right EDGE rising into cream from about 17% down. The middle half of the height will be mostly covered by the game so keep the center bright, pale and misty, vignette framing only at the outer edges. Pine branch and a lovely small ancient pavilion with sweeping tiled roof on the far RIGHT edge at y=72%, scarlet maple trees nearby. A narrow serene river in the lower quarter. One tiny elegant distant scholarly boatman in white on a single slender dark boat on the water at x=23% y=90%. Lush bright vermilion maple branches and dark natural rocks in the extreme bottom corners, mostly at the very bottom. Refined, airy, sharp little details, elegant soft negative space, distant layers of atmosphere. It is a tall landscape PAINTING only. Do not include text, seals, lettering, interfaces, cards, buttons, frames, calligraphy, borders or characters other than the single tiny boatman.
```
