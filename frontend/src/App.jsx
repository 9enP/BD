import { Navigate, Route, Routes } from 'react-router-dom';
import { useApp } from './context/AppContext';
import Header from './components/Header/Header';
import Notice from './components/Notice/Notice';
import Login from './pages/Login/Login';
import Home from './pages/Home/Home';
import TablePage from './pages/TablePage/TablePage';
import ClientCard from './pages/ClientCard/ClientCard';
import OrderCard from './pages/OrderCard/OrderCard';
import Reports from './pages/Reports/Reports';
import Search from './pages/Search/Search';
import ViewsInput from './pages/ViewsInput/ViewsInput';
import Security from './pages/Security/Security';

export default function App() {
  const { user, loading } = useApp();

  if (loading) {
    return <p className="page__loading">Загрузка…</p>;
  }
  if (!user) {
    return (
      <>
        <Login />
        <Notice />
      </>
    );
  }
  return (
    <div className="page">
      <Header />
      <main className="page__content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/spravochnik/:table" element={<TablePage />} />
          <Route path="/klient/:id" element={<ClientCard />} />
          <Route path="/naryad/:id" element={<OrderCard />} />
          <Route path="/otchety" element={<Reports />} />
          <Route path="/poisk" element={<Search />} />
          <Route path="/vvod" element={<ViewsInput />} />
          <Route path="/zashchita" element={<Security />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="page__footer">Автосервис — учёт клиентов, автомобилей и заказов-нарядов</footer>
      <Notice />
    </div>
  );
}
