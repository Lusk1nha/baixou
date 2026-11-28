//! The weekly summary: once every 7 days, in the same channels as the alerts (desktop, Telegram), outside quiet hours.
//! It is a digest of what the list already shows, not an alert, so it does not go through the outbox: a missed one is
//! simply the next week's.

use notify_telegram::Bot;
use storage_sqlite::Database;
use watch::is_quiet_hour;

use super::DesktopNotifier;
use crate::texts;

const WEEK_MS: i64 = 7 * 86_400_000;

pub async fn send_if_due(db: &Database, desktop: &DesktopNotifier) {
    let now = jiff::Timestamp::now().as_millisecond();
    let Ok(sent_at) = db.summary_sent_at() else {
        return;
    };
    // The first run only starts the clock: nobody wants a "summary" of a list added a minute ago.
    let Some(sent_at) = sent_at else {
        let _ = db.save_summary_sent_at(now);
        return;
    };
    if now - sent_at < WEEK_MS {
        return;
    }
    let Ok(settings) = db.settings() else { return };
    let hour = jiff::ZonedDateTime::now().hour();
    if settings.quiet_hours && u8::try_from(hour).is_ok_and(is_quiet_hour) {
        return;
    }
    let Ok(items) = db.watchlist(now) else { return };
    let Some((title, body)) = texts::weekly_summary(&items) else {
        return;
    };
    if settings.desktop_notifications
        && let Err(e) = desktop.show(title.clone(), body.clone())
    {
        tracing::warn!(message = %e, "weekly summary: desktop failed");
    }
    if let Ok(Some((token, chat))) = db.telegram_target()
        && let Ok(bot) = Bot::new(&token)
        && let Err(e) = bot.send(&chat, &format!("{title}\n{body}")).await
    {
        tracing::warn!(code = e.code(), "weekly summary: telegram failed");
    }
    // Sent or not, the week is over: a dead channel must not retry every minute.
    let _ = db.save_summary_sent_at(now);
}
