//! One real call to api.telegram.org, never in a loop: `cargo test -p notify-telegram --test live -- --ignored`.
//! With `BAIXOU_TELEGRAM_TOKEN` set (a bot someone wrote to), it also finds the chat and sends one message.

use notify_telegram::{Bot, TelegramError};

#[tokio::test]
#[ignore = "talks to api.telegram.org"]
async fn telegram_answers_a_real_call() {
    match std::env::var("BAIXOU_TELEGRAM_TOKEN") {
        Err(_) => {
            let bot = Bot::new("123456789:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA")
                .unwrap_or_else(|e| panic!("{e:?}"));
            assert_eq!(bot.username().await, Err(TelegramError::Unauthorized));
        }
        Ok(token) => {
            let bot = Bot::new(&token).unwrap_or_else(|e| panic!("{e:?}"));
            let name = bot.username().await.unwrap_or_else(|e| panic!("{e:?}"));
            let chat = bot.last_chat().await.unwrap_or_else(|e| panic!("{e:?}"));
            bot.send(&chat.id, "Teste do Baixou (cargo test)")
                .await
                .unwrap_or_else(|e| panic!("{e:?}"));
            println!("@{name} → {}", chat.name);
        }
    }
}
