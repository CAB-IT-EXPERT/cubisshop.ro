// Loopback-only preview. No shop API, Stripe secret, customer address or order.
export async function mountPreview(hosts, currentAmount) {
  if (!["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)) return;
  if (!window.google?.payments?.api?.PaymentsClient) {
    await new Promise((resolve, reject) => {
      const script = document.createElement("script");
      const timeout = setTimeout(reject, 12000);
      script.src = "https://pay.google.com/gp/p/js/pay.js";
      script.async = true;
      script.onload = () => { clearTimeout(timeout); resolve(); };
      script.onerror = () => { clearTimeout(timeout); reject(); };
      document.head.append(script);
    });
  }
  const client = new window.google.payments.api.PaymentsClient({ environment: "TEST" });
  const card = {
    type: "CARD",
    parameters: {
      allowedAuthMethods: ["PAN_ONLY", "CRYPTOGRAM_3DS"],
      allowedCardNetworks: ["VISA", "MASTERCARD", "AMEX", "DISCOVER"],
    },
  };
  const notices = [];
  const announce = text => notices.forEach(notice => {
    notice.textContent = text;
    notice.hidden = !text;
  });
  let opened = false;

  async function onClick() {
    const minor = currentAmount();
    if (opened || !Number.isSafeInteger(minor) || minor <= 0) return;
    opened = true;
    try {
      // Google’s example gateway produces test data only. Discard its result.
      await client.loadPaymentData({
        apiVersion: 2, apiVersionMinor: 0,
        merchantInfo: { merchantName: "Cubis Shop · Test" },
        transactionInfo: { countryCode: "RO", currencyCode: "RON", totalPriceStatus: "FINAL", totalPrice: (minor / 100).toFixed(2) },
        allowedPaymentMethods: [{
          ...card,
          tokenizationSpecification: {
            type: "PAYMENT_GATEWAY",
            parameters: { gateway: "example", gatewayMerchantId: "exampleGatewayMerchantId" },
          },
        }],
      });
      announce("Test încheiat. Nu s-au încasat bani și nu s-a trimis nicio comandă.");
    } catch (error) {
      announce(error?.statusCode === "CANCELED" ? "" : "Test indisponibil. Încearcă în Chrome cu un cont Google conectat.");
    } finally {
      opened = false;
    }
  }

  for (const host of hosts) {
    const button = document.createElement("div");
    button.className = "cs-google-pay__demo";
    button.append(client.createButton({
      buttonType: "pay", buttonColor: "black", buttonSizeMode: "fill", buttonRadius: 14,
      allowedPaymentMethods: [card], onClick,
    }));
    const notice = document.createElement("p");
    notice.className = "cs-google-pay__notice";
    notice.setAttribute("role", "status");
    notice.hidden = true;
    notices.push(notice);
    host.replaceChildren(button, notice);
  }
}
