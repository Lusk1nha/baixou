//! pt-BR texts the backend shows by itself (desktop notifications, tray menu). Everything the webview shows lives in
//! the frontend's `strings.ts`; these are the only exceptions, because they appear with the window closed.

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
    };
    let body = match notice.kind {
        AlertKind::ItemBroken => {
            "Não estamos conseguindo ler o preço. Abra o Baixou para ver o que aconteceu."
                .to_owned()
        }
        AlertKind::BackInStock => format!("{price}{store}"),
        _ => format!("{price}{store}{was}"),
    };
    (title, body)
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

    #[test]
    fn money_in_brazilian_format() {
        assert_eq!(money(379_900), "R$ 3.799,00");
        assert_eq!(money(99), "R$ 0,99");
        assert_eq!(money(123_456_789), "R$ 1.234.567,89");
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
