package jo.mishwar.app.ui

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp

/** Colours of the always-dark scenes: hero, featured cards, booking bar, tab bar. */
object Night {
    val base = Color(0xFF070B12); val bar = Color(0xFF0C1017); val line = Color(0x24FFFFFF); val glass = Color(0x1AFFFFFF)
    val muted = Color(0xBDFFFFFF); val mint = Color(0xFF5FE3B2); val amber = Color(0xFFFFB46B)
}
private fun svg(d: String) = PathParser().parsePathString(d).toPath()

// ---------------- Drawn cars ----------------
/** Mishwar's own cars, side view in a 400 x 140 box: the class of car, never its real colour. */
private class Shape(body: String, glass: List<String>, val wheels: List<Float>, val r: Float, line: String, val lamp: Float, val tail: Float, val lampY: Float) {
    val body = svg(body); val glass = glass.map(::svg); val line = svg(line)
    val top = this.body.getBounds().top; val bottom = this.body.getBounds().bottom
}
private fun arches(a: Int, b: Int, front: Int, rear: Int) = "L$front 112 L${b + 29} 112 A30 30 0 0 0 ${b - 29} 112 L${a + 29} 112 A30 30 0 0 0 ${a - 29} 112 L$rear 112"
private val SHAPES by lazy {
    val sedanBody = "M20 92 C19 78 26 72 44 69 L94 62 C122 41 152 30 198 30 C240 30 264 43 294 63 L346 71 C372 75 384 84 384 98 C384 108 381 112 374 112 ${arches(90, 306, 374, 32)} C22 112 21 104 20 92 Z"
    val sedanGlass = listOf("M116 62 C136 47 160 39 192 38 L192 63 L118 64 Z", "M200 38 C232 38 252 48 274 63 L200 63 Z")
    val sedan = Shape(sedanBody, sedanGlass, listOf(90f, 306f), 25f, "M44 82 C130 76 250 76 360 86", 366f, 22f, 84f)
    mapOf(
        "sedan" to sedan, "luxury" to sedan, "electric" to Shape(sedanBody, sedanGlass, listOf(90f, 306f), 25f, "M30 92 C130 84 260 84 372 94", 366f, 22f, 84f),
        "economy" to Shape("M34 90 C32 72 38 60 56 54 C78 38 118 28 176 28 C222 28 246 42 276 64 L328 73 C354 78 364 87 364 100 C364 109 361 112 354 112 ${arches(94, 292, 354, 46)} C36 112 35 104 34 90 Z",
            listOf("M80 60 C100 44 130 37 168 36 L168 62 L82 64 Z", "M177 36 C212 36 232 46 256 63 L177 62 Z"), listOf(94f, 292f), 24f, "M52 80 C130 75 240 76 342 88", 346f, 36f, 86f),
        "suv" to Shape("M54 84 C52 54 58 26 74 14 C96 6 140 4 186 5 C216 6 230 16 256 48 L324 57 C346 61 354 70 354 90 C354 107 352 112 346 112 ${arches(112, 292, 346, 62)} C54 112 55 102 54 84 Z",
            listOf("M76 46 C78 28 84 18 100 16 L118 15 L118 47 Z", "M126 15 L182 14 L182 48 L126 47 Z", "M190 14 C212 15 220 22 240 49 L190 48 Z"), listOf(112f, 292f), 28f, "M62 68 C140 63 250 63 344 74", 334f, 54f, 70f),
        "van" to Shape("M44 86 C42 40 46 14 62 8 C110 0 214 0 258 6 C288 12 306 36 320 60 L346 70 C362 75 368 84 368 98 C368 109 365 112 358 112 ${arches(100, 306, 358, 54)} C45 112 45 102 44 86 Z",
            listOf("M62 48 L64 24 C66 18 72 17 122 15 L122 49 Z", "M131 15 L196 14 L196 50 L131 49 Z", "M205 14 C252 14 264 22 292 57 L205 50 Z"), listOf(100f, 306f), 26f, "M54 74 C140 69 260 69 356 84", 350f, 45f, 80f),
        "pickup" to Shape("M30 82 L32 56 L162 54 L170 20 C188 10 214 8 242 10 C264 12 274 26 292 50 L342 57 C364 61 374 70 374 90 C374 107 371 112 364 112 ${arches(98, 308, 364, 40)} C32 112 30 102 30 82 Z",
            listOf("M180 48 L185 26 C196 19 208 18 218 18 L218 49 Z", "M226 18 C248 18 256 27 272 50 L226 49 Z"), listOf(98f, 308f), 29f, "M34 70 C140 66 270 66 362 76", 354f, 31f, 71f),
        "sports" to Shape("M18 92 C18 76 28 70 52 68 C86 64 104 58 128 48 C156 36 190 34 214 38 C244 43 264 56 290 68 C330 72 366 80 384 96 C390 104 388 112 378 112 ${arches(88, 314, 378, 30)} C20 112 18 104 18 92 Z",
            listOf("M128 63 C150 48 176 43 200 44 L204 65 L132 67 Z", "M210 45 C234 48 250 57 268 68 L213 66 Z"), listOf(88f, 314f), 27f, "M40 84 C130 74 240 80 368 94", 360f, 20f, 88f),
    )
}
/** A soft round glow stretched into an oval. */
private fun DrawScope.glow(cx: Float, cy: Float, rx: Float, ry: Float, vararg stops: Pair<Float, Color>) =
    withTransform({ translate(cx, cy); scale(rx, ry, Offset.Zero) }) { drawCircle(Brush.radialGradient(*stops, center = Offset.Zero, radius = 1f), 1f, Offset.Zero) }

private fun DrawScope.car(type: String, flip: Boolean, lights: Boolean) {
    val s = SHAPES[type] ?: SHAPES.getValue("sedan"); val k = size.width / 400f
    withTransform({ if (flip) scale(-1f, 1f); scale(k, k, Offset.Zero) }) {
        glow(200f, 130f, 190f, 9f, 0f to Color(0x99000000), 1f to Color.Transparent)
        drawPath(s.body, Brush.verticalGradient(0f to Color.White, 0.45f to Color(0xFFD5DAE1), 0.62f to Color(0xFF8D96A5), 1f to Color(0xFF2C333F), startY = s.top, endY = s.bottom))
        s.glass.forEach { g -> val b = g.getBounds(); drawPath(g, Brush.linearGradient(0f to Color(0xFF3C4B60), 0.5f to Color(0xFF111823), 1f to Color(0xFF0A0E15), start = b.topLeft, end = b.bottomRight)) }
        drawPath(s.line, Color.White.copy(alpha = 0.55f), style = Stroke(1.6f))
        drawRoundRect(Color(0xFF4A5260), Offset(196f, 78f), Size(16f, 3f), CornerRadius(1.5f))
        s.wheels.forEach { x ->
            val c = Offset(x, 105f); drawCircle(Color(0xFF0B0E13), s.r, c); drawCircle(Color(0xFFC3C9D2), s.r * 0.68f, c); drawCircle(Color(0xFF252B35), s.r * 0.58f, c)
            for (a in 0 until 360 step 72) rotate(a.toFloat(), c) { drawRoundRect(Color(0xFFD7DCE3), Offset(x - 1.8f, 105f - s.r * 0.62f), Size(3.6f, s.r * 0.62f), CornerRadius(1.6f)) }
            drawCircle(Color(0xFFEEF1F5), 3.6f, c)
        }
        drawRoundRect(Color(0xFFE5402F), Offset(s.tail, s.lampY - 6), Size(10f, 7f), CornerRadius(3f))
        drawRoundRect(Color(0xFFFFF6DF), Offset(s.lamp, s.lampY), Size(14f, 6f), CornerRadius(3f))
        if (lights) glow(s.lamp + 12, s.lampY + 3, 26f, 15f, 0f to Color(0xF2FFF3D0), 1f to Color(0x00FFD089))
    }
}
@Composable fun CarArt(type: String, width: Int, modifier: Modifier = Modifier, flip: Boolean = false, lights: Boolean = true) = Canvas(modifier.size(width.dp, (width * 0.35f).dp)) { car(type, flip, lights) }

// ---------------- The brand scene ----------------
private val STARS = listOf(24 to 40, 70 to 92, 118 to 30, 160 to 70, 212 to 24, 262 to 84, 300 to 44, 344 to 98, 372 to 34, 40 to 140, 320 to 150, 188 to 118)
private val FAR by lazy { svg("M0 366 L26 340 L48 344 L66 306 L96 300 L112 330 L150 346 L190 338 L214 312 L236 308 L250 334 L286 352 L318 330 L338 288 L366 284 L380 318 L400 326 L400 400 L0 400 Z") }
private val NEAR by lazy { svg("M0 384 C50 362 92 366 136 380 C190 394 240 376 292 378 C340 380 372 368 400 372 L400 400 L0 400 Z") }

/** A car crossing the desert at dusk. Only decoration. Animations follow the phone's "remove animations" setting. */
@Composable fun DuskScene(modifier: Modifier, type: String = "suv", flip: Boolean = lang == "ar", road: Int = 62, car: Float = 0.72f) = CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
    val lane by rememberInfiniteTransition(label = "road").animateFloat(0f, 1f, infiniteRepeatable(tween(900, easing = LinearEasing)), label = "lane")
    val arrive = remember(type) { Animatable(0f) }; LaunchedEffect(type) { arrive.animateTo(1f, tween(1100, easing = EaseOutCubic)) }
    val dir = if (flip) 1 else -1
    BoxWithConstraints(modifier.clipToBounds().background(Night.base)) {
        Canvas(Modifier.fillMaxSize().padding(bottom = (road - 1).dp)) {
            withTransform({ scale(size.width / 400f, size.height / 400f, Offset.Zero) }) {
                drawRect(Brush.verticalGradient(0f to Color(0xFF060A12), 0.42f to Color(0xFF0E1A2E), 0.66f to Color(0xFF3A3152), 0.82f to Color(0xFFA65A4E), 1f to Color(0xFFF3A862), startY = 0f, endY = 400f), size = Size(400f, 400f))
                glow(if (flip) 110f else 290f, 352f, 150f, 150f, 0f to Color(0xE6FFE2B0), 0.35f to Color(0x66FFB46B), 1f to Color(0x00FFB46B))
                drawPath(FAR, Color(0xD94A2F3F)); drawPath(NEAR, Color(0xFF1A1521))
            }
            STARS.forEachIndexed { i, (x, y) -> drawCircle(Color.White.copy(alpha = if (i % 2 == 1) 0.45f else 0.8f), (if (i % 3 == 0) 1.3f else 0.8f) * density, Offset(size.width * x / 400f, size.height * y / 400f)) }
        }
        Canvas(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(road.dp)) {
            drawRect(Color(0xFF0B0D12)); drawRect(Color(0x59FFBE82), size = Size(size.width, density))
            var x = (-80 + 80 * lane * dir).dp.toPx() - 80.dp.toPx()
            while (x < size.width) { drawRoundRect(Color(0x57FFFFFF), Offset(x, size.height * 0.42f), Size(46.dp.toPx(), 3.dp.toPx()), CornerRadius(2.dp.toPx())); x += 80.dp.toPx() }
        }
        val w = minOf(maxWidth.value * car, 420f); val screen = maxWidth
        CarArt(type, w.toInt(), Modifier.align(Alignment.BottomCenter).padding(bottom = (road - w * 0.056f).coerceAtLeast(0f).dp).graphicsLayer { translationX = screen.toPx() * 0.9f * dir * (1 - arrive.value) }, flip)
    }
}

// ---------------- Places ----------------
private class Place(val sky: List<Long>, val sun: Triple<Float, Float, Float>, val art: DrawScope.() -> Unit)
private val PLACES by lazy {
    fun DrawScope.p(d: Path, c: Long) = drawPath(d, Color(c))
    fun DrawScope.r(x: Int, y: Int, w: Int, h: Int, c: Long) = drawRect(Color(c), Offset(x.toFloat(), y.toFloat()), Size(w.toFloat(), h.toFloat()))
    val hill = svg("M0 150 C40 118 90 124 130 142 C160 154 182 140 200 132 V260 H0 Z")
    val houses = listOf(listOf(14, 150, 26, 24), listOf(44, 138, 22, 34), listOf(70, 146, 28, 28), listOf(102, 152, 24, 26), listOf(130, 148, 30, 30), listOf(164, 140, 26, 36), listOf(4, 178, 32, 30), listOf(40, 176, 30, 34), listOf(74, 180, 26, 30), listOf(104, 182, 34, 30), listOf(142, 184, 26, 28), listOf(170, 180, 30, 34))
    val red1 = svg("M0 140 L30 112 L58 128 L92 98 L126 126 L160 104 L200 132 V170 H0 Z"); val red2 = svg("M0 150 L40 134 L84 148 L130 132 L200 150 V170 H0 Z"); val sail = svg("M136 182 L136 150 L160 178 Z"); val hull = svg("M122 184 H166 L158 194 H130 Z")
    val far = svg("M0 142 C34 122 70 134 100 128 C140 120 168 132 200 124 V166 H0 Z"); val salt = svg("M0 206 C40 190 74 204 110 198 C150 192 176 204 200 196 V260 H0 Z"); val field = svg("M0 158 C60 140 130 148 200 136 V260 H0 Z")
    val green1 = svg("M0 150 C50 118 100 130 200 140 V260 H0 Z"); val green2 = svg("M0 184 C60 156 130 178 200 160 V260 H0 Z")
    fun DrawScope.wave(x: Float, y: Float, w: Float, c: Long, t: Float) = drawLine(Color(c), Offset(x, y), Offset(x + w, y), t, StrokeCap.Round)
    mapOf(
        "Amman" to Place(listOf(0xFF1B2A4A, 0xFF8A5A6B, 0xFFF2B27C), Triple(150f, 96f, 20f)) {
            p(hill, 0xFF7C5A55); houses.forEachIndexed { i, (x, y, w, h) -> r(x, y, w, h, if (i % 3 != 0) 0xFFE9D3B8 else 0xFFD8B998); r(x + 6, y + 8, 5, 7, if (i % 2 == 1) 0xFFFFD98A else 0xFF6E5550); r(x + 15, y + 8, 5, 7, 0xFF6E5550) }
        },
        "Aqaba" to Place(listOf(0xFF0E4C73, 0xFF3FA0B8, 0xFFFFD9A0), Triple(52f, 104f, 18f)) {
            p(red1, 0xFFA9583F); p(red2, 0xFF84402F); r(0, 164, 200, 96, 0xFF0F7C93); listOf(176f, 190f, 206f).forEachIndexed { i, y -> wave(10f + i * 30, y, 54f - i * 8, 0x80BFEDEF, 2f) }; p(sail, 0xFFFFF6E6); p(hull, 0xFF23343D)
        },
        "Dead Sea" to Place(listOf(0xFF3E4F7A, 0xFFC98F8C, 0xFFFBD9B0), Triple(100f, 112f, 24f)) {
            p(far, 0xFF8D6F84); r(0, 156, 200, 104, 0xFF9DB7C4); wave(84f, 164f, 32f, 0xCCFFE8C6, 3f); wave(78f, 176f, 44f, 0xCCFFE8C6, 3f); wave(88f, 188f, 24f, 0xCCFFE8C6, 3f); p(salt, 0xFFF4EEE4)
        },
        "Jerash" to Place(listOf(0xFF2E3F63, 0xFFB9776A, 0xFFF7C68C), Triple(44f, 100f, 18f)) {
            p(field, 0xFF8B7A4E); r(22, 104, 156, 10, 0xFFE8CFA6); listOf(28, 60, 92, 124, 156).forEach { x -> r(x, 114, 14, 82, 0xFFDDBE92); r(x + 9, 114, 5, 82, 0xFFB8946A); r(x - 3, 194, 20, 7, 0xFFC9A87C) }
        },
        "" to Place(listOf(0xFF24466B, 0xFF7FA39A, 0xFFF6D79C), Triple(146f, 100f, 20f)) { p(green1, 0xFF55755A); p(green2, 0xFF3B5A46) }, // every other city: rolling hills
    )
}
/** A drawn postcard for one city; tapping it searches there. */
@Composable fun PlaceCard(city: String, title: String, subtitle: String, onClick: () -> Unit) {
    val s = PLACES[city] ?: PLACES.getValue("")
    Box(Modifier.tap("$title, $subtitle", onClick).size(168.dp, 218.dp).clip(RoundedCornerShape(24.dp))) {
        Canvas(Modifier.fillMaxSize()) {
            val k = maxOf(size.width / 200f, size.height / 260f)
            withTransform({ scale(k, k, Offset.Zero) }) {
                drawRect(Brush.verticalGradient(0f to Color(s.sky[0]), 0.4f to Color(s.sky[1]), 0.62f to Color(s.sky[2]), startY = 0f, endY = 260f), size = Size(200f, 260f))
                val (x, y, r) = s.sun; drawCircle(Color(0x38FFE9C2), r * 2, Offset(x, y)); drawCircle(Color(0xFFFFF1D6), r, Offset(x, y)); s.art(this)
            }
            drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color(0xDB070B12)), startY = size.height * 0.48f))
        }
        Column(Modifier.align(Alignment.BottomStart).padding(start = 16.dp, end = 12.dp, bottom = 14.dp)) { Txt(title, 19, HEAVY, Color.White, max = 1); Txt(subtitle, 13, color = Color(0xDBFFFFFF), max = 1) }
    }
}
