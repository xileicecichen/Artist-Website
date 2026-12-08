import React from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import { useCachedData } from '../utils/useCachedData';
import { fetchArchiveProjects, fetchProjectWithArtworks } from '../utils/queries';
import Navbar from './Navbar';
import CopyrightBar from './CopyrightBar';
import '../styles/ProjectThumbnail.css';
import ArtImage from './ArtImage';

export default function ProjectThumbnailPage() {
    const { slug } = useParams();
    const location = useLocation();
    
    const isArchive = location.pathname === '/archive/thumbnail';

    const archive = useCachedData(isArchive ? 'archive' : null, fetchArchiveProjects);
    const single = useCachedData(isArchive ? null : `project:${slug}`, () => fetchProjectWithArtworks(slug));

    const loading = isArchive ? archive.loading : single.loading;
    const notFound = !isArchive && !single.loading && !single.error && !single.data;

    let items = [];
    if (isArchive && archive.data) {
        items = archive.data
            .filter(p => {
                const name = p.name ? p.name.toLowerCase() : '';
                // event / graduation photos have their own menu entries
                return !name.includes('event') && !name.includes('graduation');
            })
            .map(p => ({
                id: p.id,
                linkUrl: `/${p.path}/thumbnail`,
                imageUrl: [...(p.artworks || [])].sort((a, b) => a.display_order - b.display_order)[0]?.image_url,
                title: p.name
            }));
    } else if (single.data) {
        items = (single.data.artworks || []).map(art => ({
            id: art.id,
            linkUrl: `/${slug}/detail/${art.display_order}`,
            imageUrl: art.image_url,
            title: art.title || single.data.name
        }));
    }

    if (notFound) {
        return (
            <div className="thumbnailpage">
                <Navbar />
                <div className="thumbnailpage-main">
                    <h2 className="error-message">Project not found</h2>
                </div>
                <CopyrightBar />
            </div>
        );
    }

    if (loading) {
        return (
            <div className="thumbnailpage">
                <Navbar />
                <div className="thumbnailpage-main">
                    {/* Visual improvement: Simple text loader */}
                    <div style={{color: '#888', padding: '40px', fontSize: '12px'}}>
                        LOADING...
                    </div>
                </div>
                <CopyrightBar />
            </div>
        );
    }

    return (
        <div className="thumbnailpage">
            <Navbar />
            <div className="thumbnailpage-main">
                <div className="thumbnail-grid">
                    {items.map(item => (
                        <Link 
                            to={item.linkUrl} 
                            key={item.id} 
                            className="thumbnail-item"
                        >
                            <div className="thumbnail-container">
                                <ArtImage
                                    src={item.imageUrl}
                                    variant="thumb"
                                    alt={item.title}
                                    className="thumbnail-image"
                                    loading="lazy"
                                />
                            </div>
                        </Link>
                    ))}
                </div>
            </div>
            <CopyrightBar />
        </div>
    );
}