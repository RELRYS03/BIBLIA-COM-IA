package dev.biblechat.reconstrucao;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import java.util.Calendar;

public class ReminderReceiver extends BroadcastReceiver {
    private static final String ALARM = "dev.biblechat.reconstrucao.DAILY_REMINDER";

    private static SharedPreferences settings(Context context) {
        return context.getSharedPreferences("reminders", Context.MODE_PRIVATE);
    }

    private static PendingIntent alarm(Context context) {
        Intent intent = new Intent(context, ReminderReceiver.class).setAction(ALARM);
        return PendingIntent.getBroadcast(context, 11, intent, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static void enable(Context context, int hour, int minute, String body) {
        settings(context).edit().putBoolean("enabled", true).putInt("hour", hour)
            .putInt("minute", minute).putString("body", body).apply();
        schedule(context, hour, minute);
    }

    static void disable(Context context) {
        settings(context).edit().putBoolean("enabled", false).apply();
        context.getSystemService(AlarmManager.class).cancel(alarm(context));
    }

    private static void schedule(Context context, int hour, int minute) {
        Calendar time = Calendar.getInstance();
        time.set(Calendar.HOUR_OF_DAY, hour);
        time.set(Calendar.MINUTE, minute);
        time.set(Calendar.SECOND, 0);
        time.set(Calendar.MILLISECOND, 0);
        if (time.getTimeInMillis() <= System.currentTimeMillis()) time.add(Calendar.DAY_OF_YEAR, 1);
        context.getSystemService(AlarmManager.class).setInexactRepeating(AlarmManager.RTC_WAKEUP,
            time.getTimeInMillis(), AlarmManager.INTERVAL_DAY, alarm(context));
    }

    @Override public void onReceive(Context context, Intent intent) {
        SharedPreferences prefs = settings(context);
        if (!prefs.getBoolean("enabled", false)) return;
        if (!ALARM.equals(intent.getAction())) {
            schedule(context, prefs.getInt("hour", 8), prefs.getInt("minute", 0));
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        String title = "Bible Chat";
        manager.createNotificationChannel(new NotificationChannel("daily", title, NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(context, 12, new Intent(context, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification notice = new Notification.Builder(context, "daily")
            .setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle(title)
            .setContentText(prefs.getString("body", title)).setContentIntent(open).setAutoCancel(true).build();
        manager.notify(11, notice);
    }
}
