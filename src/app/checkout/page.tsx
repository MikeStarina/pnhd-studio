import { Metadata } from "next";
import CheckoutClient from "./checkoutClient";

export const metadata: Metadata = {
    title: "Оформление заказа | Пинхэд Студия",
    description: "Оформи заказ на сайте Пинхэд Студии. Удобный процесс покупки с выбором способов оплаты и доставки",
    metadataBase: new URL("https://studio.pnhd.ru"),
    alternates: {
        canonical: "/checkout",
    },
};

export default function Page() {
    return <CheckoutClient />;
}