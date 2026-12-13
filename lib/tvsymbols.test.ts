import { test } from "node:test";
import assert from "node:assert/strict";
import { fromTradingViewSymbol, parseTradingViewList, toTradingViewList, toTvSymbol } from "./tvsymbols.ts";

test("TradingView → Yahoo", () => {
  assert.equal(fromTradingViewSymbol("XETR:SAP"), "SAP.DE");
  assert.equal(fromTradingViewSymbol("NASDAQ:NVDA"), "NVDA");
  assert.equal(fromTradingViewSymbol("NYSE:BRK.B"), "BRK-B");
  assert.equal(fromTradingViewSymbol("BINANCE:BTCUSDT"), "BTC-USD");
  assert.equal(fromTradingViewSymbol("FX:EURUSD"), "EURUSD=X");
  assert.equal(fromTradingViewSymbol("OANDA:EURGBP"), "EURGBP=X");
  assert.equal(fromTradingViewSymbol("XETR:DAX"), "^GDAXI");
  assert.equal(fromTradingViewSymbol("LSE:SHEL"), "SHEL.L");
});

test("Yahoo → TradingView und zurück", () => {
  for (const y of ["SAP.DE", "NVDA", "BRK-B", "BTC-USD", "EURUSD=X", "^GDAXI", "SHEL.L", "NOVO-B.CO"]) {
    assert.equal(fromTradingViewSymbol(toTvSymbol(y)), y, y);
  }
});

test("Exportierte TradingView-Liste mit Abschnitten", () => {
  const r = parseTradingViewList("###Tech,NASDAQ:NVDA,NASDAQ:AAPL\n###Deutschland,XETR:SAP,XETR:RHM,NASDAQ:NVDA");
  assert.deepEqual(r.symbols, ["NVDA", "AAPL", "SAP.DE", "RHM.DE"]);
  assert.deepEqual(r.sections, ["Tech", "Deutschland"]);
  assert.equal(toTradingViewList(["SAP.DE", "NVDA"]), "XETR:SAP,NVDA");
});
