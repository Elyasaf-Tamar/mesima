package il.mesima.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * אנדרואיד מפעיל את זה בשעה שנקבעה, גם כשהאפליקציה סגורה או נהרגה.
 * ההתראה מפורסמת כאן ישירות — בלי WebView ובלי JavaScript.
 * זה מה שהופך תזכורת שעה לתזכורת אמיתית ולא להצגה שקורית רק כשפתוח.
 */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val link=runCatching{intent.getStringExtra("meta")?.let{org.json.JSONObject(it)}}.getOrNull()
        if(intent.action=="il.mesima.COMPLETE"){
            val id=intent.getStringExtra("id")?:return
            val meta=link?:NativeRepo.meta(ctx,id)
            NativeRepo.complete(ctx,meta.optString("taskId"),meta.optString("day").ifBlank{NativeRepo.today()})
            return
        }
        if (intent.action == "il.mesima.ACK") {
            val id = intent.getStringExtra("id") ?: return
            androidx.core.app.NotificationManagerCompat.from(ctx).cancel(id.hashCode())
            return
        }
        if (intent.action == "il.mesima.SNOOZE") {
            val id = intent.getStringExtra("id") ?: return
            val saved=Sched.snooze(ctx, id,
                intent.getStringExtra("title") ?: "משימה",
                intent.getStringExtra("body") ?: "", 15, link)
            if(saved)androidx.core.app.NotificationManagerCompat.from(ctx).cancel(id.hashCode())
            return
        }
        if (intent.action == "il.mesima.UPKEEP") {
            /* תחזוקה בלבד: מזיז את החלון קדימה, לא מציג כלום */
            Sched.reapply(ctx)
            MesimaWidget.updateAll(ctx)
            return
        }
        val id = intent.getStringExtra("id") ?: return
        val title = intent.getStringExtra("title") ?: "משימה"
        val body = intent.getStringExtra("body") ?: ""
        Sched.fire(ctx,id,title,body,link)
        /* הפריט שירה כבר בעבר; רישום מחדש מנקה אותו ומשאיר את השאר */
        Sched.reapply(ctx)
        TimerWidget.updateAll(ctx)   // טיימר שהסתיים חוזר למצב "לחיצה מתחילה"
    }
}
