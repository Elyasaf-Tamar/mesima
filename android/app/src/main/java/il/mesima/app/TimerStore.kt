package il.mesima.app

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** Countdown timers ("בשרי לחלבי" — six hours). The WebView owns the list and
 * publishes it inside the alarm plan. A widget tap starts a timer here without
 * the WebView: it is queued as a command for the page and kept locally until the
 * page acknowledges it, so the alarm and the widget work while the app is closed. */
object TimerStore {
 private fun prefs(c:Context)=c.getSharedPreferences("mesima_timers",Context.MODE_PRIVATE)
 private fun objects(a:JSONArray?)=(0 until (a?.length()?:0)).mapNotNull{a?.optJSONObject(it)}
 val DEFAULT:JSONObject get()=JSONObject().put("id","meat").put("label","בשרי לחלבי").put("min",360)

 fun presets(plan:JSONObject?):List<JSONObject> =
  objects(plan?.optJSONObject("timers")?.optJSONArray("presets")).filter{it.optString("id").isNotBlank()&&it.optInt("min")>0}.ifEmpty{listOf(DEFAULT)}

 /** Page timers plus widget starts the page has not applied yet. */
 fun running(plan:JSONObject?,local:JSONArray,pending:JSONArray,now:Long):List<JSONObject> {
  val queued=objects(pending).filter{it.optString("action")=="timerStart"}.map{it.optString("id")}.toSet()
  val byId=LinkedHashMap<String,JSONObject>()
  for(r in objects(plan?.optJSONObject("timers")?.optJSONArray("running")))byId[r.optString("id")]=r
  for(r in objects(local))if(r.optString("cmd") in queued)byId[r.optString("id")]=r
  return byId.values.filter{it.optLong("endAt")>now&&it.optString("id").isNotBlank()}.sortedBy{it.optLong("endAt")}
 }
 fun local(c:Context)=runCatching{JSONArray(prefs(c).getString("local","[]"))}.getOrDefault(JSONArray())
 fun running(c:Context,now:Long=System.currentTimeMillis())=running(Sched.rules(c),local(c),NativeRepo.pending(c),now)

 /** A copy of the plan whose timers.running is what should actually ring. */
 fun withRunning(plan:JSONObject,running:List<JSONObject>):JSONObject {
  val copy=JSONObject(plan.toString());val t=copy.optJSONObject("timers")?:JSONObject()
  return copy.put("timers",t.put("running",JSONArray(running)))
 }

 /** One tap, no confirmation. A running timer is never reset from the widget. */
 @Synchronized fun start(c:Context,id:String?=null,now:Long=System.currentTimeMillis()):Boolean {
  val plan=Sched.rules(c);val p=presets(plan).let{all->all.find{it.optString("id")==id}?:all.first()}
  val tid=p.optString("id")
  if(running(c,now).any{it.optString("id")==tid})return false
  val cmd=UUID.randomUUID().toString()
  if(!NativeRepo.enqueue(c,JSONObject().put("id",cmd).put("action","timerStart").put("timerId",tid).put("at",now)))return false
  val queued=objects(NativeRepo.pending(c)).map{it.optString("id")}.toSet()
  val keep=JSONArray(objects(local(c)).filter{it.optString("cmd") in queued&&it.optString("id")!=tid})
  keep.put(JSONObject().put("id",tid).put("label",p.optString("label","טיימר")).put("startAt",now).put("endAt",now+p.optInt("min")*60000L).put("cmd",cmd))
  prefs(c).edit().putString("local",keep.toString()).commit()
  Sched.reapply(c);MesimaWidget.updateAll(c);MainActivity.changed()
  return true
 }
}
