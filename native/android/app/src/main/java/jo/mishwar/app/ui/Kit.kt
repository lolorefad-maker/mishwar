package jo.mishwar.app.ui

import androidx.activity.compose.LocalActivity
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOutCubic
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.core.view.WindowCompat
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.FlowRowScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.DirectionsCar
import androidx.compose.material.icons.rounded.EmojiEvents
import androidx.compose.material.icons.rounded.FlashOn
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.StarBorder
import androidx.compose.material.icons.rounded.VerifiedUser
import androidx.compose.material.icons.rounded.WorkspacePremium
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import jo.mishwar.app.core.ApiError
import jo.mishwar.app.core.S
import jo.mishwar.app.core.Score
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

val BOLD = FontWeight.Bold; val HEAVY = FontWeight.ExtraBold; val SEMI = FontWeight.SemiBold

// ---------------- Loading data and running actions ----------------
class Loaded<A> {
    var value by mutableStateOf<A?>(null); var error by mutableStateOf<String?>(null)
    internal var tick by mutableIntStateOf(0)
    fun reload() { tick++ }
}
/** Loads when the screen appears, again each time the user comes back to it, and when a key changes. */
@Composable fun <A> rememberLoad(vararg keys: Any?, block: suspend () -> A): Loaded<A> {
    val state = remember { Loaded<A>() }; val owner = LocalLifecycleOwner.current; val fn by rememberUpdatedState(block)
    LaunchedEffect(owner, state.tick, *keys) {
        owner.repeatOnLifecycle(Lifecycle.State.RESUMED) { try { state.value = fn(); state.error = null } catch (e: ApiError) { state.error = e.message } }
    }
    return state
}
/** Runs one action at a time and keeps its error for the screen to show. */
class Task(private val scope: CoroutineScope) {
    var busy by mutableStateOf<String?>(null); var error by mutableStateOf<String?>(null)
    fun run(name: String = "x", block: suspend () -> Unit) {
        if (busy != null) return
        busy = name; error = null
        scope.launch(Dispatchers.Main.immediate) { try { block() } catch (e: ApiError) { error = e.message } finally { busy = null } }
    }
}
@Composable fun rememberTask(): Task { val scope = rememberCoroutineScope(); return remember { Task(scope) } }

// ---------------- Layout ----------------
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun TopBar(title: String) {
    val nav = LocalNav.current
    TopAppBar(title = { Txt(title, 18, BOLD, max = 1) }, colors = TopAppBarDefaults.topAppBarColors(containerColor = P.bg, titleContentColor = P.text),
        navigationIcon = { IconButton({ nav.popBackStack() }) { Icon(Icons.AutoMirrored.Rounded.ArrowBack, S.back(), tint = P.text) } })
}
@Composable fun Screen(title: String, content: @Composable ColumnScope.() -> Unit) {
    Scaffold(topBar = { TopBar(title) }, containerColor = P.bg) { pad -> Page(Modifier.padding(pad), content) }
}
@Composable fun Page(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxSize().background(P.bg).imePadding().verticalScroll(rememberScrollState()).padding(16.dp).padding(bottom = 24.dp + LocalTabSpace.current), Arrangement.spacedBy(14.dp), content = content)
}
/** A screen that shows its data, or a spinner, or what went wrong. */
@Composable fun <A : Any> LoadedScreen(title: String, data: Loaded<A>, content: @Composable ColumnScope.(A) -> Unit) = Screen(title) {
    val v = data.value
    if (data.error != null) ErrorBox(data.error)
    if (v != null) content(v) else if (data.error == null) Spinner()
}
@Composable fun Spinner() = Box(Modifier.fillMaxWidth().padding(40.dp), Alignment.Center) { CircularProgressIndicator(color = P.primary) }
@Composable fun Line(modifier: Modifier = Modifier, gap: Int = 8, content: @Composable RowScope.() -> Unit) = Row(modifier, Arrangement.spacedBy(gap.dp), Alignment.CenterVertically, content)
@Composable fun Between(modifier: Modifier = Modifier, content: @Composable RowScope.() -> Unit) = Row(modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically, content)
@OptIn(ExperimentalLayoutApi::class)
@Composable fun Flow(gap: Int = 8, content: @Composable FlowRowScope.() -> Unit) = FlowRow(horizontalArrangement = Arrangement.spacedBy(gap.dp), verticalArrangement = Arrangement.spacedBy(gap.dp), content = content)
@Composable fun Card(modifier: Modifier = Modifier, color: Color = P.card, border: Color = P.line, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(24.dp)
    Column(modifier.fillMaxWidth().clip(shape).background(color).border(1.dp, border, shape).then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier).padding(16.dp), Arrangement.spacedBy(10.dp), content = content)
}
@Composable fun Divider() = HorizontalDivider(color = P.line)

/** Touch that answers: the surface gives a little while pressed. */
@Composable fun Modifier.tap(label: String? = null, onClick: () -> Unit): Modifier {
    val source = remember { MutableInteractionSource() }; val pressed by source.collectIsPressedAsState(); val k by animateFloatAsState(if (pressed) 0.97f else 1f, label = "press")
    return graphicsLayer { scaleX = k; scaleY = k }.clickable(source, null, role = Role.Button, onClick = onClick).then(if (label != null) Modifier.semantics { contentDescription = label } else Modifier)
}
/** Content that rises into place when it first appears. */
@Composable fun Rise(index: Int = 0, content: @Composable () -> Unit) {
    val v = remember { Animatable(0f) }; LaunchedEffect(Unit) { v.animateTo(1f, tween(420, minOf(index, 6) * 60, EaseOutCubic)) }
    Box(Modifier.graphicsLayer { alpha = v.value; translationY = (1 - v.value) * 18.dp.toPx() }) { content() }
}
/** Bottom sheet with a scrolling body and a button that always stays in reach. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable fun Sheet(title: String, onClose: () -> Unit, footer: @Composable () -> Unit, content: @Composable ColumnScope.() -> Unit) = ModalBottomSheet(onClose, sheetState = rememberModalBottomSheetState(true), containerColor = P.bg) {
    Column(Modifier.weight(1f, false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp), Arrangement.spacedBy(16.dp)) { Txt(title, 24, HEAVY); content() }
    Box(Modifier.padding(horizontal = 20.dp, vertical = 14.dp)) { footer() }
}
/** Light clock and battery while a dark picture is behind them. */
@Composable fun LightClock(on: Boolean) {
    val window = LocalActivity.current?.window ?: return; val night = isSystemInDarkTheme()
    DisposableEffect(on, night) { val bars = WindowCompat.getInsetsController(window, window.decorView); bars.isAppearanceLightStatusBars = !on && !night; onDispose { bars.isAppearanceLightStatusBars = !night } }
}

// ---------------- Text ----------------
@Composable fun Txt(text: String, size: Int = 15, weight: FontWeight = FontWeight.Normal, color: Color = P.text, modifier: Modifier = Modifier, center: Boolean = false, max: Int = Int.MAX_VALUE, style: TextStyle = TextStyle.Default) =
    Text(text, modifier, color, fontSize = size.sp, fontWeight = weight, fontFamily = style.fontFamily ?: if (weight == HEAVY) DISPLAY else BODY, lineHeight = (size * if (weight == HEAVY) 1.35 else 1.5).sp, textAlign = if (center) TextAlign.Center else TextAlign.Start, maxLines = max, overflow = TextOverflow.Ellipsis, style = style)
/** Text written by people: Arabic reads right to left even in the English app, and the other way round. */
@Composable fun Said(text: String, size: Int = 15, color: Color = P.text) = Txt(text, size, color = color, style = TextStyle(textDirection = TextDirection.Content))
@Composable fun Muted(text: String, size: Int = 13, modifier: Modifier = Modifier, center: Boolean = false) = Txt(text, size, color = P.muted, modifier = modifier, center = center)
@Composable fun H1(text: String) = Txt(text, 28, HEAVY)
@Composable fun H2(text: String) = Txt(text.replaceFirstChar { it.uppercase() }, 20, HEAVY)
@Composable fun Pair(label: String, value: String, bold: Boolean = false, color: Color = P.text) = Between { Txt(label, color = if (bold) P.text else P.muted, weight = if (bold) BOLD else FontWeight.Normal, modifier = Modifier.weight(1f)); Txt(value, if (bold) 17 else 15, if (bold) HEAVY else SEMI, color) }
@Composable fun ErrorBox(text: String?) { if (text != null) Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(P.dangerSoft).padding(12.dp)) { Txt(text, 14, color = P.danger) } }
@Composable fun Empty(text: String, icon: ImageVector = Icons.Rounded.DirectionsCar) = Column(Modifier.fillMaxWidth().padding(32.dp), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) { Icon(icon, null, Modifier.size(44.dp), P.muted); Muted(text, 15, center = true) }

// ---------------- Controls ----------------
enum class Kind { Primary, Ghost, Danger, Dark, Gold }
@Composable fun Btn(title: String, icon: ImageVector? = null, kind: Kind = Kind.Primary, modifier: Modifier = Modifier, busy: Boolean = false, enabled: Boolean = true, small: Boolean = false, onClick: () -> Unit) {
    val bg = when (kind) { Kind.Primary -> P.primary; Kind.Ghost -> Color.Transparent; Kind.Danger -> P.danger; Kind.Dark -> P.ink; Kind.Gold -> P.gold }
    val fg = when (kind) { Kind.Ghost -> P.text; Kind.Dark -> P.bg; Kind.Primary -> P.onPrimary; else -> P.card }
    Button(onClick, (if (small) modifier else modifier.fillMaxWidth()).heightIn(min = if (small) 44.dp else 54.dp), enabled && !busy, CircleShape,
        ButtonDefaults.buttonColors(bg, fg, bg.copy(alpha = bg.alpha * 0.45f), fg.copy(alpha = 0.6f)), border = if (kind == Kind.Ghost) BorderStroke(1.dp, P.line) else null, contentPadding = PaddingValues(horizontal = if (small) 14.dp else 18.dp)) {
        if (busy) CircularProgressIndicator(Modifier.size(20.dp), fg, 2.dp) else Line {
            if (icon != null) Icon(icon, null, Modifier.size(if (small) 16.dp else 18.dp))
            Txt(title, if (small) 14 else 16, BOLD, LocalContentColor.current, max = 1)
        }
    }
}
@Composable fun Chip(label: String, on: Boolean = false, icon: ImageVector? = null, onClick: () -> Unit) =
    Line(Modifier.clip(CircleShape).background(if (on) P.ink else P.chip).clickable(role = Role.Button, onClick = onClick).semantics { selected = on }.padding(horizontal = 14.dp, vertical = 9.dp), 6) {
        if (icon != null) Icon(icon, null, Modifier.size(14.dp), if (on) P.bg else P.text)
        Txt(label, 13, SEMI, if (on) P.bg else P.text)
    }
@Composable fun Choice(label: String, values: List<String>, value: String, name: @Composable (String) -> String, onChange: (String) -> Unit) = Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
    Txt(label, 13, SEMI, P.muted); Flow { values.forEach { v -> Chip(name(v), v == value) { onChange(v) } } }
}
@Composable fun Field(label: String, value: String, modifier: Modifier = Modifier, hint: String? = null, placeholder: String? = null, type: KeyboardType = KeyboardType.Text, options: KeyboardOptions? = null, lines: Int = 1, max: Int = 200, onChange: (String) -> Unit) =
    Column(modifier.fillMaxWidth(), Arrangement.spacedBy(6.dp)) {
        Txt(label, 13, SEMI, P.muted)
        OutlinedTextField(value, { onChange(it.take(max)) }, Modifier.fillMaxWidth().semantics { contentDescription = label }, placeholder = placeholder?.let { { Muted(it, 16) } }, singleLine = lines == 1, minLines = lines, shape = RoundedCornerShape(14.dp),
            keyboardOptions = options ?: KeyboardOptions(keyboardType = type, autoCorrectEnabled = type == KeyboardType.Text), visualTransformation = if (type == KeyboardType.Password) PasswordVisualTransformation() else VisualTransformation.None,
            colors = OutlinedTextFieldDefaults.colors(focusedContainerColor = P.card, unfocusedContainerColor = P.card, unfocusedBorderColor = P.line, focusedBorderColor = P.primary, focusedTextColor = P.text, unfocusedTextColor = P.text))
        if (hint != null) Muted(hint, 12)
    }
@Composable fun Toggle(label: String, on: Boolean, sub: String? = null, onChange: (Boolean) -> Unit) = Between { Column(Modifier.weight(1f)) { Txt(label, weight = SEMI); if (sub != null) Muted(sub, 12) }; Switch(on, onChange, Modifier.semantics { contentDescription = label }, colors = SwitchDefaults.colors(uncheckedTrackColor = P.chip, uncheckedThumbColor = P.muted, uncheckedBorderColor = P.muted)) }
@Composable fun ListItem(icon: ImageVector, title: String, sub: String? = null, onClick: () -> Unit) = Line(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(vertical = 8.dp), 12) {
    Box(Modifier.size(36.dp).clip(RoundedCornerShape(10.dp)).background(P.chip), Alignment.Center) { Icon(icon, null, Modifier.size(18.dp), P.text) }
    Column(Modifier.weight(1f)) { Txt(title, weight = SEMI); if (sub != null) Muted(sub) }
    Icon(Icons.AutoMirrored.Rounded.KeyboardArrowRight, null, Modifier.size(20.dp), P.muted)
}
/** Asks before something that cannot be undone. */
@Composable fun Confirm(title: String, text: String, yes: String, onClose: () -> Unit, onYes: () -> Unit) = AlertDialog(onClose, confirmButton = { TextButton({ onClose(); onYes() }) { Txt(yes, weight = BOLD, color = P.danger) } }, dismissButton = { TextButton(onClose) { Txt(S.back()) } }, title = { Txt(title, 19, BOLD) }, text = { Txt(text) })
@Composable fun Notice(text: String, onClose: () -> Unit) = AlertDialog(onClose, confirmButton = { TextButton(onClose) { Txt("OK", weight = BOLD, color = P.primary) } }, text = { Txt(text) })

// ---------------- Ratings and badges ----------------
@Composable fun Stars(value: Double, count: Int? = null) = Line(Modifier.clearAndSetSemantics { contentDescription = "%.1f / 5".format(value) }, 3) {
    if (value == 0.0) Muted("★ —") else { Icon(Icons.Rounded.Star, null, Modifier.size(15.dp), P.star); Txt("%.1f".format(java.util.Locale.ROOT, value), 14, BOLD); if (count != null) Muted("($count)") }
}
@Composable fun Stars(s: Score) = Stars(s.avg, s.count)
@Composable fun RatingInput(label: String, value: Int, onChange: (Int) -> Unit) = Between {
    Txt(label, modifier = Modifier.weight(1f))
    Row { for (n in 1..5) IconButton({ onChange(n) }, Modifier.size(38.dp)) { Icon(if (n <= value) Icons.Rounded.Star else Icons.Rounded.StarBorder, "$label $n", tint = P.star) } }
}
@Composable fun Badges(list: List<String>) { if (list.isNotEmpty()) Flow(6) {
    list.forEach { b ->
        val gold = b == "superhost"
        Line(Modifier.clip(CircleShape).background(if (gold) P.goldSoft else P.primarySoft).padding(horizontal = 8.dp, vertical = 4.dp), 4) {
            Icon(when (b) { "verified" -> Icons.Rounded.VerifiedUser; "superhost" -> Icons.Rounded.EmojiEvents; "fast_responder" -> Icons.Rounded.FlashOn; "top_guest" -> Icons.Rounded.WorkspacePremium; else -> Icons.Rounded.Check }, null, Modifier.size(12.dp), if (gold) P.gold else P.primary)
            Txt(S[b](), 12, SEMI)
        }
    }
} }
@Composable fun StatusPill(status: String) {
    val c = when (status) { "pending" -> P.gold; "approved" -> P.info; "confirmed", "active" -> P.primary; "cancelled", "declined" -> P.danger; else -> P.muted }
    Box(Modifier.clip(CircleShape).background(c.copy(alpha = 0.14f)).padding(horizontal = 10.dp, vertical = 4.dp)) { Txt(S["status_$status"](), 12, BOLD, c) }
}
@Composable fun Initial(name: String, size: Int, bg: Color = P.primarySoft, fg: Color = P.primary) = Surface(Modifier.size(size.dp).widthIn(size.dp), CircleShape, bg) { Box(contentAlignment = Alignment.Center) { Txt(name.take(1), (size * 0.4).toInt(), HEAVY, fg) } }
