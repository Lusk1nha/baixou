//! Connectivity probe: a TCP connection to two public resolvers on port 443. No HTTP, nothing sent; it only tells
//! "the internet is reachable" apart from "this store is down".

use std::{net::SocketAddr, time::Duration};

use kernel::BoxFuture;
use tokio::{net::TcpStream, time::timeout};
use watch::NetworkProbe;

const TARGETS: [&str; 2] = ["1.1.1.1:443", "8.8.8.8:443"];
const PER_TARGET: Duration = Duration::from_secs(3);

/// Online when any target accepts a connection.
#[derive(Debug, Default, Clone, Copy)]
pub struct TcpProbe;

impl NetworkProbe for TcpProbe {
    fn is_online(&self) -> BoxFuture<'_, bool> {
        Box::pin(async {
            for target in TARGETS {
                let Ok(addr) = target.parse::<SocketAddr>() else {
                    continue;
                };
                if matches!(
                    timeout(PER_TARGET, TcpStream::connect(addr)).await,
                    Ok(Ok(_))
                ) {
                    return true;
                }
            }
            false
        })
    }
}
