//! pt-BR texts the backend shows by itself (desktop notifications, tray menu). Everything the webview shows lives in
//! the frontend's `strings.ts`; these are the only exceptions, because they appear with the window closed.

use storage_sqlite::ItemSummary;
use watch::{AlertKind, AlertNotice};

pub const TRAY_OPEN: &str = "Abrir o Baixou";
pub const TRAY_QUIT: &str = "Sair";
pub const TRAY_TOOLTIP: &str = "Baixou: de olho nos preços";

pub const TRAY_CHECK_NOW: &str = "Checar agora";

/// The tray menu's first line: what needs the person's eyes.
pub fn tray_attention_line(attention: usize) -> String {
    match attention {
        0 => "Tudo em dia".to_owned(),
        1 => "1 item precisa de atenção".to_owned(),
        n => format!("{n} itens precisam de atenção"),
    }
}

/// The tray menu's second line: the clock time (`14:32`) of the scheduler's last run, `None` before its first. A
/// time, not "5 min ago": the menu cannot refresh when it opens, so a relative time would be wrong by then.
pub fn tray_last_run_line(at: Option<&str>) -> String {
    at.map_or_else(
        || "Ainda não checou".to_owned(),
        |at| format!("Última checagem: {at}"),
    )
}

/// The tray menu's third line: the clock time of the next check, `None` when nothing is watched.
pub fn tray_next_line(at: Option<&str>) -> String {
    at.map_or_else(
        || "Nada para checar".to_owned(),
        |at| format!("Próxima checagem: {at}"),
    )
}

pub const TRAY_DROPS_TITLE: &str = "Maiores quedas da semana";

/// Up to three lines for the tray menu: the items that fell most in the week (same rule as the weekly summary:
/// healthy reads only), `↓ 8% · name · R$ 3.379,90`.
pub fn tray_drop_lines(items: &[ItemSummary]) -> Vec<String> {
    // Biggest by percent, since that is what each line says (the summary ranks by money).
    let mut falls: Vec<(i64, &ItemSummary)> = items
        .iter()
        .filter(|i| i.status == "active" && i.health == "healthy")
        .filter_map(|i| {
            let fall = i.week_ago_price? - i.price?;
            (fall > 0).then(|| (fall * 100 / i.week_ago_price.unwrap_or(1), i))
        })
        .collect();
    falls.sort_by_key(|(percent, _)| std::cmp::Reverse(*percent));
    falls
        .iter()
        .take(3)
        .filter_map(|(percent, item)| {
            let name: String = item.name.chars().take(28).collect();
            let ellipsis = if item.name.chars().count() > 28 {
                "…"
            } else {
                ""
            };
            Some(format!(
                "↓ {percent}% · {name}{ellipsis} · {}",
                money(item.price?)
            ))
        })
        .collect()
}

pub fn tray_tooltip(attention: usize) -> String {
    match attention {
        0 => TRAY_TOOLTIP.to_owned(),
        1 => format!("{TRAY_TOOLTIP} · 1 item precisa de atenção"),
        n => format!("{TRAY_TOOLTIP} · {n} itens precisam de atenção"),
    }
}

/// R$ 3.799,00
pub fn money(minor: i64) -> String {
    let reais = minor / 100;
    let cents = (minor % 100).abs();
    let digits = reais.abs().to_string();
    let mut grouped = String::new();
    for (i, c) in digits.chars().enumerate() {
        if i > 0 && (digits.len() - i).is_multiple_of(3) {
            grouped.push('.');
        }
        grouped.push(c);
    }
    let sign = if minor < 0 { "-" } else { "" };
    format!("{sign}R$ {grouped},{cents:02}")
}

/// Title and body of the desktop notification for an alert.
pub fn notification(notice: &AlertNotice) -> (String, String) {
    let price = notice.price_minor.map(money).unwrap_or_default();
    let was = notice
        .previous_minor
        .filter(|p| Some(*p) != notice.price_minor)
        .map(|p| format!(" (antes {})", money(p)))
        .unwrap_or_default();
    let store = if notice.store.is_empty() {
        String::new()
    } else {
        format!(" na {}", notice.store)
    };
    let title = match notice.kind {
        AlertKind::BelowTarget => format!("Bateu a meta: {}", notice.item_name),
        AlertKind::DropPercent => format!("Caiu bastante: {}", notice.item_name),
        AlertKind::NewLow => format!("Menor preço já visto: {}", notice.item_name),
        AlertKind::BackInStock => format!("Voltou ao estoque: {}", notice.item_name),
        AlertKind::ItemBroken => format!("Parou de atualizar: {}", notice.item_name),
        AlertKind::VerdictLow => format!("Google diz que está barato: {}", notice.item_name),
    };
    let body = match notice.kind {
        AlertKind::ItemBroken => {
            "Não estamos conseguindo ler o preço. Abra o Baixou para ver o que aconteceu."
                .to_owned()
        }
        AlertKind::BackInStock => format!("{price}{store}"),
        // Flights only: `previous_minor` holds how much below normal Google says it is (0 when it does not say).
        AlertKind::VerdictLow => match notice.previous_minor.filter(|below| *below > 0) {
            Some(below) => format!("{price} · {} abaixo do normal", money(below)),
            None => format!("{price} · preços abaixo do normal"),
        },
        _ => format!("{price}{store}{was}"),
    };
    (title, body)
}

/// The weekly summary: how many items fell this week, the three biggest falls and how many sit on their goal.
/// `None` for an empty list (nothing to summarise).
pub fn weekly_summary(items: &[ItemSummary]) -> Option<(String, String)> {
    let watching: Vec<_> = items.iter().filter(|i| i.status == "active").collect();
    if watching.is_empty() {
        return None;
    }
    let mut falls: Vec<(i64, &ItemSummary)> = watching
        .iter()
        .filter(|i| i.health == "healthy")
        .filter_map(|i| Some((i.week_ago_price? - i.price?, *i)))
        .filter(|(fall, _)| *fall > 0)
        .collect();
    falls.sort_by_key(|(fall, _)| std::cmp::Reverse(*fall));
    let on_goal = watching
        .iter()
        .filter(|i| i.health == "healthy" && i.price.zip(i.target).is_some_and(|(p, t)| p <= t))
        .count();
    let mut lines = vec![format!(
        "{} acompanhados, {} caíram, {} na meta.",
        watching.len(),
        falls.len(),
        on_goal
    )];
    for (fall, item) in falls.iter().take(3) {
        lines.push(format!(
            "• {}: {} (−{} na semana)",
            item.name,
            item.price.map(money).unwrap_or_default(),
            money(*fall)
        ));
    }
    Some(("Resumo da semana".to_owned(), lines.join("\n")))
}

/// The page in the app an alert's notification opens: the item, or the flight (flight alerts carry no store link).
pub fn page_path(notice: &AlertNotice) -> String {
    let page = if notice.url.is_empty() {
        "flight"
    } else {
        "item"
    };
    format!("/{page}/{}", notice.item_id)
}

/// Sent to the chat right after setup finds it, so the person sees it worked.
pub const TELEGRAM_WELCOME: &str =
    "Pronto! Os avisos do Baixou vão chegar aqui quando um preço baixar.";

/// The Telegram message for an alert: the same title and body as the desktop, plus the page to tap.
pub fn telegram(notice: &AlertNotice) -> String {
    let (title, body) = notification(notice);
    if notice.url.is_empty() {
        format!("{title}\n{body}")
    } else {
        format!("{title}\n{body}\n{}", notice.url)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_tray_lines_say_what_needs_attention_and_when_it_last_checked() {
        assert_eq!(tray_attention_line(0), "Tudo em dia");
        assert_eq!(tray_attention_line(1), "1 item precisa de atenção");
        assert_eq!(tray_attention_line(3), "3 itens precisam de atenção");
        assert_eq!(tray_last_run_line(None), "Ainda não checou");
        assert_eq!(tray_last_run_line(Some("14:32")), "Última checagem: 14:32");
    }

    fn row(name: &str, price: i64, week_ago: i64, target: Option<i64>) -> ItemSummary {
        ItemSummary {
            id: name.into(),
            name: name.into(),
            host: String::new(),
            store: String::new(),
            url: String::new(),
            status: "active",
            health: "healthy",
            price: Some(price),
            previous_price: None,
            week_ago_price: Some(week_ago),
            lowest_price: None,
            target,
            sparkline: vec![],
            last_seen_at: None,
            last_checked_at: None,
            offer_count: 1,
            has_image: false,
        }
    }

    #[test]
    fn the_tray_lists_the_three_biggest_falls_and_the_next_check() {
        let items = [
            row("Fone", 90_000, 95_000, None),
            row("PS5", 399_000, 429_000, None),
            row("TV", 600_000, 590_000, None),
            row(
                "Um nome de produto bem comprido que passa do limite",
                80_000,
                100_000,
                None,
            ),
        ];
        assert_eq!(
            tray_drop_lines(&items),
            [
                "↓ 20% · Um nome de produto bem compr… · R$ 800,00",
                "↓ 6% · PS5 · R$ 3.990,00",
                "↓ 5% · Fone · R$ 900,00",
            ]
        );
        assert!(tray_drop_lines(&[row("TV", 600_000, 590_000, None)]).is_empty());
        assert_eq!(tray_next_line(Some("15:10")), "Próxima checagem: 15:10");
        assert_eq!(tray_next_line(None), "Nada para checar");
    }

    #[test]
    fn the_weekly_summary_counts_and_names_the_biggest_falls() {
        let items = [
            row("PS5", 399_000, 429_000, Some(400_000)),
            row("TV", 600_000, 590_000, None),
            row("Fone", 90_000, 95_000, None),
        ];
        let (title, body) = weekly_summary(&items).unwrap();
        assert_eq!(title, "Resumo da semana");
        assert_eq!(
            body,
            "3 acompanhados, 2 caíram, 1 na meta.\n• PS5: R$ 3.990,00 (−R$ 300,00 na semana)\n• Fone: R$ 900,00 (−R$ 50,00 na semana)"
        );
        assert!(weekly_summary(&[]).is_none());
    }

    #[test]
    fn a_notification_opens_the_item_or_the_flight() {
        let mut notice = AlertNotice {
            alert_id: "a".into(),
            item_id: "x1".into(),
            item_name: String::new(),
            store: String::new(),
            url: "https://www.kabum.com.br/p".into(),
            kind: AlertKind::NewLow,
            price_minor: None,
            previous_minor: None,
            created_at: 0,
        };
        assert_eq!(page_path(&notice), "/item/x1");
        notice.url.clear();
        assert_eq!(page_path(&notice), "/flight/x1");
    }

    #[test]
    fn money_in_brazilian_format() {
        assert_eq!(money(379_900), "R$ 3.799,00");
        assert_eq!(money(99), "R$ 0,99");
        assert_eq!(money(123_456_789), "R$ 1.234.567,89");
    }

    #[test]
    fn a_verdict_alert_says_how_far_below_normal() {
        let mut notice = AlertNotice {
            alert_id: "a".into(),
            item_id: "f".into(),
            item_name: "São Paulo (GRU) → Roma".into(),
            store: String::new(),
            url: String::new(),
            kind: AlertKind::VerdictLow,
            price_minor: Some(490_500),
            previous_minor: Some(74_500),
            created_at: 0,
        };
        assert_eq!(
            notification(&notice),
            (
                "Google diz que está barato: São Paulo (GRU) → Roma".into(),
                "R$ 4.905,00 · R$ 745,00 abaixo do normal".into()
            )
        );
        notice.previous_minor = Some(0);
        assert_eq!(
            notification(&notice).1,
            "R$ 4.905,00 · preços abaixo do normal"
        );
    }

    #[test]
    fn a_flight_alert_names_the_route_without_a_store() {
        let notice = AlertNotice {
            alert_id: "a".into(),
            item_id: "f".into(),
            item_name: "São Paulo (GRU) → Calama".into(),
            store: String::new(),
            url: String::new(),
            kind: AlertKind::NewLow,
            price_minor: Some(312_000),
            previous_minor: Some(321_200),
            created_at: 0,
        };
        assert_eq!(
            telegram(&notice),
            "Menor preço já visto: São Paulo (GRU) → Calama\nR$ 3.120,00 (antes R$ 3.212,00)"
        );
    }

    #[test]
    fn a_goal_notification_says_price_store_and_before() {
        let notice = AlertNotice {
            alert_id: "a".into(),
            item_id: "i".into(),
            item_name: "PS5".into(),
            store: "Kabum".into(),
            url: "https://www.kabum.com.br/produto/1".into(),
            kind: AlertKind::BelowTarget,
            price_minor: Some(399_000),
            previous_minor: Some(428_900),
            created_at: 0,
        };
        assert_eq!(
            notification(&notice),
            (
                "Bateu a meta: PS5".into(),
                "R$ 3.990,00 na Kabum (antes R$ 4.289,00)".into()
            )
        );
        assert_eq!(
            telegram(&notice),
            "Bateu a meta: PS5\nR$ 3.990,00 na Kabum (antes R$ 4.289,00)\nhttps://www.kabum.com.br/produto/1"
        );
    }
}
