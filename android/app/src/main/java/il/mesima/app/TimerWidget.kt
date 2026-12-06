package il.mesima.app

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import java.time.Instant
import java.time.ZoneId

/** Home-screen timer: tap once to start the first timer (no confirmation);
 * while it runs the widget counts down and a tap opens the timers screen
 * instead, so a stray touch can never restart it. */
class TimerWidget:AppWidgetProvider(){
 companion object {
  fun updateAll(c:Context){
   val m=AppWidgetManager.getInstance(c);m.getAppWidgetIds(ComponentName(c,TimerWidget::class.java)).forEach{render(c,m,it)}
  }
  fun span(min:Int)=if(min%60==0)"${min/60}:00" else "${min/60}:${(min%60).toString().padStart(2,'0')}"
  /** 2×1 (between other widgets) gets the compact layout; 2×2 and up the large one.
   * Android 12+ picks by the actual size; older versions by the reported height. */
  fun render(c:Context,m:AppWidgetManager,id:Int){
   val small=views(c,id,R.layout.timer_widget_small);val large=views(c,id,R.layout.timer_widget)
   if(android.os.Build.VERSION.SDK_INT>=31)m.updateAppWidget(id,RemoteViews(mapOf(android.util.SizeF(60f,30f) to small,android.util.SizeF(60f,110f) to large)))
   else m.updateAppWidget(id,if(m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,40)<100)small else large)
  }
  private fun views(c:Context,id:Int,layout:Int):RemoteViews{
   val v=RemoteViews(c.packageName,layout);val now=System.currentTimeMillis();val compact=layout==R.layout.timer_widget_small
   val preset=TimerStore.presets(Sched.rules(c)).first();val run=TimerStore.running(c,now)
   val r=run.find{it.optString("id")==preset.optString("id")}?:run.firstOrNull()
   if(r==null){
    v.setTextViewText(R.id.timer_title,"⏱ "+preset.optString("label","טיימר"))
    v.setTextViewText(R.id.timer_idle,span(preset.optInt("min",360)))
    v.setViewVisibility(R.id.timer_idle,View.VISIBLE);v.setViewVisibility(R.id.timer_clock,View.GONE)
    v.setTextViewText(R.id.timer_sub,"נגיעה מתחילה")
    val start=Intent(c,TimerActionReceiver::class.java).setAction("il.mesima.TIMER_START").setData(Uri.parse("mesima-timer://start/$id")).putExtra("timerId",preset.optString("id"))
    v.setOnClickPendingIntent(R.id.timer_root,PendingIntent.getBroadcast(c,id,start,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
   }else{
    val end=r.optLong("endAt")
    v.setTextViewText(R.id.timer_title,"⏱ "+r.optString("label","טיימר"))
    v.setViewVisibility(R.id.timer_idle,View.GONE);v.setViewVisibility(R.id.timer_clock,View.VISIBLE)
    v.setChronometer(R.id.timer_clock,SystemClock.elapsedRealtime()+(end-now),null,true)
    v.setChronometerCountDown(R.id.timer_clock,true)
    val hm=Instant.ofEpochMilli(end).atZone(ZoneId.systemDefault()).toLocalTime().toString().take(5)
    v.setTextViewText(R.id.timer_sub,(if(compact)"עד " else "נגמר ב־")+hm+if(run.size>1)" · ועוד ${run.size-1}" else "")
    val open=Intent(c,MainActivity::class.java).setData(Uri.parse("mesima-timer://open/$id")).putExtra("widgetAction","timers").putExtra("widgetId","").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    v.setOnClickPendingIntent(R.id.timer_root,PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,MesimaWidget.launchOptions()))
   }
   return v
  }
 }
 override fun onUpdate(c:Context,m:AppWidgetManager,ids:IntArray){ids.forEach{render(c,m,it)}}
 override fun onAppWidgetOptionsChanged(c:Context,m:AppWidgetManager,id:Int,b:android.os.Bundle){render(c,m,id)}
}

class TimerActionReceiver:BroadcastReceiver(){
 override fun onReceive(c:Context,i:Intent){
  if(i.action!="il.mesima.TIMER_START")return
  if(TimerStore.start(c,i.getStringExtra("timerId"))){
   val r=TimerStore.running(c).firstOrNull()
   val hm=r?.let{Instant.ofEpochMilli(it.optLong("endAt")).atZone(ZoneId.systemDefault()).toLocalTime().toString().take(5)}.orEmpty()
   android.widget.Toast.makeText(c,"⏱ ${r?.optString("label")?:"טיימר"} התחיל"+if(hm.isNotBlank())" · נגמר ב־$hm" else "",android.widget.Toast.LENGTH_SHORT).show()
  }
  TimerWidget.updateAll(c)
 }
}
