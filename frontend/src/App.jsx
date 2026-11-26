import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute } from './components/ProtectedRoute.jsx';
import { AppShell } from './components/TopNav.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import POS from './pages/POS.jsx';
import Items from './pages/Items.jsx';
import Inventory from './pages/Inventory.jsx';
import MetalRates from './pages/MetalRates.jsx';
import Customers from './pages/Customers.jsx';
import Suppliers from './pages/Suppliers.jsx';
import Purchases from './pages/Purchases.jsx';
import OldGoldExchange from './pages/OldGoldExchange.jsx';
import Manufacturing from './pages/Manufacturing.jsx';
import Returns from './pages/Returns.jsx';
import Repairs from './pages/Repairs.jsx';
import CashSession from './pages/CashSession.jsx';
import StockVerification from './pages/StockVerification.jsx';
import Reports from './pages/Reports.jsx';
import Settings from './pages/Settings.jsx';
import Users from './pages/Users.jsx';
import AuditLog from './pages/AuditLog.jsx';

function Protected({ children }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Protected><Dashboard /></Protected>} />
      <Route path="/pos" element={<Protected><POS /></Protected>} />
      <Route path="/items" element={<Protected><Items /></Protected>} />
      <Route path="/inventory" element={<Protected><Inventory /></Protected>} />
      <Route path="/metal-rates" element={<Protected><MetalRates /></Protected>} />
      <Route path="/customers" element={<Protected><Customers /></Protected>} />
      <Route path="/suppliers" element={<Protected><Suppliers /></Protected>} />
      <Route path="/purchases" element={<Protected><Purchases /></Protected>} />
      <Route path="/old-gold-exchange" element={<Protected><OldGoldExchange /></Protected>} />
      <Route path="/manufacturing" element={<Protected><Manufacturing /></Protected>} />
      <Route path="/returns" element={<Protected><Returns /></Protected>} />
      <Route path="/repairs" element={<Protected><Repairs /></Protected>} />
      <Route path="/cash-session" element={<Protected><CashSession /></Protected>} />
      <Route path="/stock-verification" element={<Protected><StockVerification /></Protected>} />
      <Route path="/reports" element={<Protected><Reports /></Protected>} />
      <Route path="/settings" element={<Protected><Settings /></Protected>} />
      <Route path="/users" element={<Protected><Users /></Protected>} />
      <Route path="/audit-log" element={<Protected><AuditLog /></Protected>} />
    </Routes>
  );
}
