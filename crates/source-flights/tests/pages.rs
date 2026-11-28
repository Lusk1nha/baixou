//! The parser on Google Flights pages saved in spike S3 (2026-11-28, docs/spikes.md).

use source_flights::{for_passengers, place_query, read_results, search_url};
use watch::{FlightOutcome, FlightQuery, FlightVerdict};

fn page(name: &str) -> String {
    std::fs::read_to_string(format!(
        "{}/tests/fixtures/{name}",
        env!("CARGO_MANIFEST_DIR")
    ))
    .unwrap_or_else(|e| panic!("{name}: {e}"))
}

#[test]
fn a_one_way_page_gives_every_fare_and_googles_verdict() {
    let FlightOutcome::Fares { fares, verdict } =
        read_results(200, "", &page("google-gru-ssa-oneway.html"))
    else {
        panic!("no fares");
    };
    assert_eq!(
        fares.len(),
        18,
        "every flight of GRU→SSA on 27 Jan, as in S3"
    );
    let cheapest = fares
        .iter()
        .min_by_key(|f| f.price_minor)
        .unwrap_or_else(|| panic!("empty"));
    assert_eq!(cheapest.price_minor, 31_500);
    assert!(fares.iter().any(|f| f.airline == "Gol"
        && f.stops == 0
        && f.departs == "22:05"
        && f.arrives == "00:25"));
    assert!(
        fares
            .iter()
            .any(|f| f.airline == "LATAM" && f.price_minor == 33_100),
        "\"Operado por\" labels too"
    );
    assert_eq!(verdict, Some(FlightVerdict::Low(Some(11_600))));
}

#[test]
fn a_round_trip_page_reads_total_prices_and_shared_flights() {
    let FlightOutcome::Fares { fares, verdict } =
        read_results(200, "", &page("google-gru-fco-roundtrip.html"))
    else {
        panic!("no fares");
    };
    assert_eq!(fares.len(), 7);
    assert_eq!(fares.iter().map(|f| f.price_minor).min(), Some(490_500));
    assert!(
        fares
            .iter()
            .any(|f| f.airline == "LATAM e Vueling" && f.stops == 1)
    );
    assert_eq!(verdict, Some(FlightVerdict::Low(Some(74_500))));
}

#[test]
fn an_unknown_place_and_blocks_are_not_fares() {
    assert_eq!(
        read_results(200, "", &page("google-unknown-place.html")),
        FlightOutcome::NotFound
    );
    assert!(matches!(
        read_results(429, "", ""),
        FlightOutcome::Blocked { .. }
    ));
    assert!(matches!(
        read_results(200, "https://www.google.com/sorry/index", "<html></html>"),
        FlightOutcome::Blocked { .. }
    ));
}

#[test]
fn the_search_is_the_natural_language_query_of_s3() {
    let q = FlightQuery {
        origin: "GRU".into(),
        destination: "Calama".into(),
        depart_date: "2027-02-04".into(),
        return_date: Some("2027-02-10".into()),
        passengers: 1,
    };
    assert_eq!(
        search_url(&q),
        "https://www.google.com/travel/flights?q=Flights+to+Calama+from+GRU+on+2027-02-04+through+2027-02-10\
         &hl=pt-BR&gl=BR&curr=BRL"
    );
}

#[test]
fn a_party_of_two_pays_twice_the_one_adult_fare_and_the_verdict_amount_follows() {
    let one = read_results(200, "", &page("google-gru-ssa-oneway.html"));
    let FlightOutcome::Fares {
        fares: base,
        verdict: Some(FlightVerdict::Low(Some(low))),
    } = one.clone()
    else {
        panic!("no fares with a low verdict");
    };
    let FlightOutcome::Fares { fares, verdict } = for_passengers(one.clone(), 2) else {
        panic!("no fares");
    };
    assert!(
        base.iter()
            .zip(&fares)
            .all(|(a, b)| b.price_minor == a.price_minor * 2)
    );
    assert_eq!(verdict, Some(FlightVerdict::Low(Some(low * 2))));
    assert_eq!(
        for_passengers(one.clone(), 1),
        one,
        "one adult changes nothing"
    );
    assert_eq!(
        for_passengers(FlightOutcome::NotFound, 3),
        FlightOutcome::NotFound
    );
}

#[test]
fn a_picked_airport_goes_as_its_code_and_free_text_as_typed() {
    // S8, 2026-11-28: "Roma" found no fares, "FCO airport" 18; bare "CJC" failed, "CJC airport" found 12.
    assert_eq!(place_query("Calama (CJC)"), "CJC airport");
    assert_eq!(place_query(" São Paulo (GRU) "), "GRU airport");
    assert_eq!(place_query("Calama"), "Calama");
    assert_eq!(place_query("Foo (bar)"), "Foo (bar)");
}
