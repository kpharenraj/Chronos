import { Dialog, useMediaQuery } from '@mui/material';

export default function ResponsiveDialog(props) {
  const isMobile = useMediaQuery('(max-width:599px)');
  return <Dialog {...props} fullScreen={isMobile || props.fullScreen} />;
}
