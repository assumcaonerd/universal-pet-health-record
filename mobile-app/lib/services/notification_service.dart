import 'package:crypto/crypto.dart';
import 'package:flutter_timezone/flutter_timezone.dart';
import '../core/offline_store.dart';
import 'reminder_service.dart';
import 'dart:convert';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;
import '../models/care_reminder.dart';
import 'reminder_state_service.dart';

class NotificationPreferences {
  const NotificationPreferences(
      {this.vaccines = true,
      this.medications = true,
      this.followUps = true,
      this.advanceHours = 24});
  final bool vaccines;
  final bool medications;
  final bool followUps;
  final int advanceHours;

  Map<String, dynamic> toJson() => {
        'vaccines': vaccines,
        'medications': medications,
        'followUps': followUps,
        'advanceHours': advanceHours
      };
  factory NotificationPreferences.fromJson(Map<String, dynamic> json) =>
      NotificationPreferences(
          vaccines: json['vaccines'] as bool? ?? true,
          medications: json['medications'] as bool? ?? true,
          followUps: json['followUps'] as bool? ?? true,
          advanceHours: (json['advanceHours'] as num?)?.toInt() ?? 24);
}

class NotificationService {
  NotificationService({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _storage;
  final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  final _store = OfflineStore();
  String get _prefsKey => _store.key('care_notification_preferences_v1');
  static int _revision = 0;
  static Future<void> _serial = Future.value();
  Future<void> cancel() async {
    _revision++;
    try {
      await _serial;
      await _plugin.cancelAll();
    } catch (_) {}
  }

  Future<void> refresh(OfflineStore store) async {
    try {
      final pets = await store.loadPets();
      final list = await ReminderService(store).upcoming(pets);
      if (store.active) await reschedule(list);
    } catch (_) {
      /* Reminder settings expose whether scheduling is available. */
    }
  }

  Future<bool> request() async {
    try {
      return await _plugin
              .resolvePlatformSpecificImplementation<
                  AndroidFlutterLocalNotificationsPlugin>()
              ?.requestNotificationsPermission() ??
          await _plugin
              .resolvePlatformSpecificImplementation<
                  IOSFlutterLocalNotificationsPlugin>()
              ?.requestPermissions(alert: true, badge: true, sound: true) ??
          false;
    } catch (_) {
      return false;
    }
  }

  Future<void> initialize() async {
    tzdata.initializeTimeZones();
    const android = AndroidInitializationSettings('@mipmap/ic_launcher');
    const ios = DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false);
    await _plugin
        .initialize(const InitializationSettings(android: android, iOS: ios));
  }

  Future<NotificationPreferences> preferences() async {
    final raw = await _storage.read(key: _prefsKey);
    if (raw == null) return const NotificationPreferences();
    return NotificationPreferences.fromJson(
        Map<String, dynamic>.from(jsonDecode(raw) as Map));
  }

  Future<void> savePreferences(NotificationPreferences prefs) =>
      _storage.write(key: _prefsKey, value: jsonEncode(prefs.toJson()));

  bool _enabled(CareReminder item, NotificationPreferences prefs) =>
      switch (item.kind) {
        CareReminderKind.vaccine => prefs.vaccines,
        CareReminderKind.medication => prefs.medications,
        CareReminderKind.followUp => prefs.followUps
      };

  Future<bool> reschedule(List<CareReminder> reminders) async {
    final revision = ++_revision;
    var success = false;
    _serial = _serial.then((_) async {
      if (!_store.active || revision != _revision) return;
      try {
        final prefs = await preferences();
        final states = await ReminderStateService(storage: _storage).all();
        final now = DateTime.now();
        final zone = await FlutterTimezone.getLocalTimezone();
        tz.setLocalLocation(tz.getLocation(zone.identifier));
        final scheduled = <String, DateTime>{};
        for (final item in reminders) {
          final state = states[item.id];
          if (!_enabled(item, prefs) || state?.completed == true) continue;
          final when = alertTime(item, prefs, now, state?.snoozedUntil);
          if (when != null) scheduled[item.id] = when;
        }
        if (!_store.active || revision != _revision) return;
        await _plugin.cancelAll();
        final pending = scheduled.entries.toList()
          ..sort((a, b) => a.value.compareTo(b.value));
        final ids = <int>{};
        for (final entry in pending.take(60)) {
          if (!_store.active || revision != _revision) return;
          var id = int.parse(
              sha256.convert(utf8.encode(entry.key)).toString().substring(0, 7),
              radix: 16);
          while (!ids.add(id)) {
            id++;
          }
          await _plugin.zonedSchedule(
              id,
              'Cuidados do pet',
              'Abra o aplicativo para ver o lembrete.',
              tz.TZDateTime.from(entry.value, tz.local),
              const NotificationDetails(
                  android: AndroidNotificationDetails(
                      'care_reminders', 'Cuidados do pet',
                      visibility: NotificationVisibility.private,
                      importance: Importance.high,
                      priority: Priority.high),
                  iOS: DarwinNotificationDetails()),
              androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle);
        }
        success = true;
      } catch (_) {
        success = false;
      }
    });
    await _serial;
    return success;
  }
}

DateTime? alertTime(CareReminder item, NotificationPreferences prefs,
    DateTime now, DateTime? snooze) {
  final early = item.kind == CareReminderKind.medication
      ? item.dueAt
      : item.dueAt.subtract(Duration(hours: prefs.advanceHours));
  final time = snooze ?? (early.isAfter(now) ? early : item.dueAt);
  return time.isAfter(now) ? time : null;
}
