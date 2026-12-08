import { useSelector } from 'react-redux';

export default function useTimeFormat() {
  return useSelector((state) => (
    state.auth?.data?.timeFormat === '24h' ? '24h' : '12h'
  ));
}
