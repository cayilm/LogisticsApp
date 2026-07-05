import { useState } from 'react';
import { NavLink, Route, Routes } from 'react-router-dom';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Customers from './pages/Customers';
import CustomerDetail from './pages/CustomerDetail';
import Orders from './pages/Orders';
import OrderDetail from './pages/OrderDetail';
import Couriers from './pages/Couriers';
import Shipments from './pages/Shipments';
import ShipmentDetail from './pages/ShipmentDetail';
import ShipmentCreate from './pages/ShipmentCreate';

const NAV = [
  { to: '/', label: 'Genel Özet', ico: '📊', end: true },
  { to: '/shipments', label: 'Sevkiyatlar', ico: '🚚' },
  { to: '/orders', label: 'Siparişler', ico: '📦' },
  { to: '/customers', label: 'Müşteriler', ico: '🏥' },
  { to: '/products', label: 'Ürünler', ico: '🧾' },
  { to: '/couriers', label: 'Kuryeler', ico: '🛵' },
];

export default function App() {
  const [open, setOpen] = useState(false);

  return (
    <div className="layout">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <span>🚚</span> Lojistik Yönetim
        </div>
        <nav onClick={() => setOpen(false)}>
          {NAV.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end}>
              <span className="ico">{n.ico}</span>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="foot">Dağıtım Yönetim Paneli · v0.1</div>
      </aside>

      <div className="main">
        <button
          className="menu-btn ghost"
          style={{ position: 'fixed', top: 12, left: 12, zIndex: 30 }}
          onClick={() => setOpen((o) => !o)}
        >
          ☰
        </button>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/products" element={<Products />} />
          <Route path="/customers" element={<Customers />} />
          <Route path="/customers/:id" element={<CustomerDetail />} />
          <Route path="/orders" element={<Orders />} />
          <Route path="/orders/:id" element={<OrderDetail />} />
          <Route path="/couriers" element={<Couriers />} />
          <Route path="/shipments" element={<Shipments />} />
          <Route path="/shipments/new" element={<ShipmentCreate />} />
          <Route path="/shipments/:id" element={<ShipmentDetail />} />
        </Routes>
      </div>
    </div>
  );
}
