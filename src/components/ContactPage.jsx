import '../styles/SubPage.css';
import Navbar from './Navbar';
import CopyrightBar from './CopyrightBar';
import { getAssetPath } from '../utils/paths.js';
import { useCachedData } from '../utils/useCachedData';
import { fetchContact } from '../utils/queries';

// Used until the text is loaded (or if it was never set in the dashboard)
const DEFAULT_CONTACT = {
  intro: 'For inquiries about artwork, commissions, or exhibitions:',
  email: 'xileicecichen@gmail.com',
  instagram: 'xilei_ceci_chen',
};


export default function ContactPage() {
  const { data } = useCachedData('contact', fetchContact);
  const c = { ...DEFAULT_CONTACT, ...(data || {}) };
  const handle = (c.instagram || '').replace(/^@/, '');

  return (
    <div className="subpage">
        <Navbar />
        <div className='contact-main'>
            <div className='contact-content'>
                <img
                className="contact-img"
                src={getAssetPath("/images/contact-page/contact-page.webp")}
                draggable={false}
                />
                <span className={'contact-text'}>
                    {c.intro} <br />
                    {c.email && (
                        <>Email: <a href={`mailto:${c.email}`} target="_blank" rel="noopener noreferrer">{c.email}</a> <br /></>
                    )}
                    {handle && (
                        <>Instagram: <a href={`https://www.instagram.com/${encodeURIComponent(handle)}`} target="_blank" rel="noopener noreferrer">@{handle}</a> <br /></>
                    )}
                </span>
            </div>
        </div>
        <CopyrightBar />
    </div>
  );
}