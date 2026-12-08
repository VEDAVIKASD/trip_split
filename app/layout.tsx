import "./style.css";
import "leaflet/dist/leaflet.css";
export const metadata = {
  title: "TripSplit · Group travel planner",
  description: "Plan routes and settle shared travel expenses.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
