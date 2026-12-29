package jo.mishwar.app.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowForward
import androidx.compose.material3.Icon
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import jo.mishwar.app.core.S

/** العربية | English, always written in their own language so anyone can find theirs. */
@Composable fun LangSwitch(onDark: Boolean = false) {
    val session = LocalSession.current
    Row(Modifier.clip(CircleShape).background(if (onDark) Night.glass else P.chip).border(1.dp, if (onDark) Night.line else P.line, CircleShape).padding(3.dp)) {
        listOf("ar" to "العربية", "en" to "English").forEach { (k, name) -> val on = session.lang == k
            Box(Modifier.clip(CircleShape).background(if (on) (if (onDark) Color.White else P.card) else Color.Transparent).clickable(role = Role.RadioButton) { session.useLang(k) }.semantics { selected = on }.heightIn(min = 40.dp).padding(horizontal = 14.dp), Alignment.Center) { Txt(name, 14, SEMI, if (onDark) (if (on) Night.base else Color.White) else P.text) } }
    }
}

/** First-launch story in three scenes, with the language choice. Shown once; "Skip" is always there. */
@Composable fun WelcomeScreen() {
    val session = LocalSession.current; var i by rememberSaveable { mutableIntStateOf(0) }; LightClock(true)
    val slides = listOf(
        listOf("suv", L("أهلاً بمشوار", "Welcome to Mishwar"), L("سيارة جارك،\nبسعر أحسن.", "Your neighbour's car,\nat a better price."), L("أجّر من ناس موثّقين بهوية ورخصة، وكل تقييم بالاتجاهين.", "Rent from people verified by ID and licence, with ratings both ways.")),
        listOf("sports", L("مشاركة الرحلة", "Live trip sharing"), L("أهلك معك\nعالطريق.", "Family rides\nalong."), L("ابعتلهم رابط بيوري مكانك وقت الرحلة بس، وبيوقف لحاله لما تخلص.", "Send them a link that shows where you are during the trip only. It stops by itself when you return.")),
        listOf("van", L("مساعد مشوار", "Mishwar Assistant"), L("احكيله ميزانيتك،\nوهو بيخطط.", "Tell it your budget,\nit plans the trip."), L("بيقارن السيارات، بيحسبلك البنزين للعقبة ورم، وبيجهزلك الحجز بضغطة.", "It compares cars, works out the fuel to Aqaba or Rum, and prepares the booking in one tap.")))
    val last = i == slides.lastIndex
    Column(Modifier.fillMaxSize().background(Night.base)) {
        Box(Modifier.fillMaxWidth().weight(1.3f)) {
            DuskScene(Modifier.fillMaxSize(), slides[i][0], road = 70, car = 0.8f); Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(60.dp).background(Brush.verticalGradient(listOf(Color.Transparent, Night.base))))
            Between(Modifier.statusBarsPadding().padding(horizontal = 18.dp, vertical = 8.dp)) { Txt(S.appName(), 22, HEAVY, Color.White); Line { LangSwitch(true); if (!last) Txt(L("تخطّي", "Skip"), 14, SEMI, Color(0xCCFFFFFF), Modifier.clip(CircleShape).clickable(role = Role.Button) { session.closeWelcome() }.padding(horizontal = 12.dp, vertical = 12.dp)) } }
        }
        Column(Modifier.weight(1f).navigationBarsPadding().padding(horizontal = 24.dp).padding(bottom = 16.dp), Arrangement.SpaceBetween) {
            AnimatedContent(i, label = "slide") { n -> Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { Txt(slides[n][1], 14, BOLD, Night.mint); Txt(slides[n][2], 32, HEAVY, Color.White); Txt(slides[n][3], 16, color = Night.muted) } }
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Row(Modifier.align(Alignment.CenterHorizontally), Arrangement.spacedBy(6.dp)) { slides.indices.forEach { n -> Box(Modifier.size(if (n == i) 26.dp else 8.dp, 8.dp).clip(RoundedCornerShape(4.dp)).background(if (n == i) Color.White else Color(0x47FFFFFF))) } }
                Row(Modifier.tap { if (last) session.closeWelcome() else i++ }.fillMaxWidth().clip(CircleShape).background(Color.White).heightIn(min = 58.dp), Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), Alignment.CenterVertically) { Txt(if (last) L("يلا نبلش", "Let's go") else L("التالي", "Next"), 17, HEAVY, Night.base); Icon(Icons.AutoMirrored.Rounded.ArrowForward, null, Modifier.size(18.dp), Night.base) }
            }
        }
    }
}
