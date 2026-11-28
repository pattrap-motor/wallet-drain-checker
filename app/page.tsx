import QRCode from "qrcode";
import HomeClient from "@/components/HomeClient";

export default async function HomePage() {
  let qrDataUrl = "";
  try {
    qrDataUrl = await QRCode.toDataURL("0x46B95Db15f683D843fE83205bDEEA95b80272159", {
      width: 320,
      margin: 1,
    });
  } catch {
    qrDataUrl = "";
  }
  return <HomeClient qrDataUrl={qrDataUrl} />;
}
