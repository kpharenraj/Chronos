import { Navigate, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';

export default function GuestRoute() {
  const user = useSelector((state) => state.auth.data);
  return user ? <Navigate to="/" replace /> : <Outlet />;
}
