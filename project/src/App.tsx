import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Layout from './components/layout/Layout';
import Auth from './pages/Auth';
import Dashboard from './pages/Dashboard';
import Companies from './pages/Companies';
import Products from './pages/Products';
import PriceMaster from './pages/PriceMaster';
import NewQuotation from './pages/NewQuotation';
import QuotationHistory from './pages/QuotationHistory';
import Followups from './pages/Followups';
import Settings from './pages/Settings';

function ProtectedApp() {
  const { session, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return <Auth />;
  }

  return (
    <Routes>
      <Route path="/" element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="companies" element={<Companies />} />
        <Route path="products" element={<Products />} />
        <Route path="price-master" element={<PriceMaster />} />
        <Route path="new-quotation" element={<NewQuotation />} />
        <Route path="quotations" element={<QuotationHistory />} />
        <Route path="quotations/:id" element={<QuotationHistory />} />
        <Route path="followups" element={<Followups />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ProtectedApp />
        <Toaster
          position="top-right"
          toastOptions={{
            duration: 3000,
            style: {
              fontSize: '13px',
              maxWidth: '360px',
            },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
