//! Price text as stores publish it, to minor units.

use kernel::Money;
use serde_json::Value;

/// `4289`, `2564.05`, `"2699.00"`, `"4.499,00"`, `"R$ 4.499,00"` → minor units. `None` for anything else.
pub fn money(value: &Value, currency: &str) -> Option<Money> {
    match value {
        Value::Number(n) => Money::parse_decimal(&n.to_string(), currency),
        Value::String(s) => money_text(s, currency),
        _ => None,
    }
}

/// Text form of [`money`].
pub fn money_text(text: &str, currency: &str) -> Option<Money> {
    let digits: String = text
        .chars()
        .filter(|c| c.is_ascii_digit() || *c == '.' || *c == ',')
        .collect();
    let normal = if digits.contains(',') {
        // Brazilian format: dots group thousands, the comma is the decimal separator.
        digits.replace('.', "").replace(',', ".")
    } else if digits.matches('.').count() > 1
        || digits.split('.').nth(1).is_some_and(|f| f.len() == 3)
    {
        // "4.499" or "1.234.567": dots are thousands.
        digits.replace('.', "")
    } else {
        digits
    };
    Money::parse_decimal(&normal, currency)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn every_shape_stores_publish() {
        let brl = |m: i64| Some(Money::new(m, "BRL"));
        assert_eq!(money(&json!(4289), "BRL"), brl(428_900));
        assert_eq!(money(&json!(2564.05), "BRL"), brl(256_405));
        assert_eq!(money(&json!("2699.00"), "BRL"), brl(269_900));
        assert_eq!(money(&json!("4.499,00"), "BRL"), brl(449_900));
        assert_eq!(money_text("R$\u{a0}4.369,91", "BRL"), brl(436_991));
        assert_eq!(money_text("4.499", "BRL"), brl(449_900));
        assert_eq!(money(&json!(null), "BRL"), None);
        assert_eq!(money(&json!("grátis"), "BRL"), None);
    }
}
