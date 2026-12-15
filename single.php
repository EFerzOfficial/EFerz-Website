<?php
/**
 * The template for displaying single posts and custom post types.
 *
 * @package EFerz
 * @version 1.6.5
 */

get_header();
?>
<main id="primary" class="eferz-wp-shell eferz-wp-shell--narrow">
    <?php while (have_posts()) : the_post();
        $categories = get_the_category();
        $primary_cat = !empty($categories) ? $categories[0] : null;
        $raw_words = str_word_count(wp_strip_all_tags((string) get_the_content()));
        $read_mins = max(1, (int) ceil($raw_words / 220));
    ?>
        <article id="post-<?php the_ID(); ?>" <?php post_class('eferz-wc-card'); ?>>
            <nav class="eferz-breadcrumb" aria-label="Breadcrumb">
                <a href="<?php echo esc_url(home_url('/')); ?>">Home</a>
                <span aria-hidden="true">/</span>
                <a href="<?php echo esc_url(home_url('/blog/')); ?>">Blog</a>
                <?php if ($primary_cat) : ?>
                    <span aria-hidden="true">/</span>
                    <a href="<?php echo esc_url(get_category_link($primary_cat->term_id)); ?>"><?php echo esc_html($primary_cat->name); ?></a>
                <?php endif; ?>
            </nav>

            <header class="eferz-article-header">
                <h1 class="eferz-article-title"><?php the_title(); ?></h1>
                <div class="eferz-article-meta">
                    <?php if ($primary_cat) : ?>
                        <span class="eferz-article-meta-cat"><?php echo esc_html($primary_cat->name); ?></span>
                        <span aria-hidden="true">&middot;</span>
                    <?php endif; ?>
                    <span><?php echo esc_html(get_the_date()); ?></span>
                    <span aria-hidden="true">&middot;</span>
                    <span><?php echo esc_html($read_mins . ' min read'); ?></span>
                    <span aria-hidden="true">&middot;</span>
                    <span><?php echo esc_html(get_the_author()); ?></span>
                </div>
            </header>

            <?php if (has_post_thumbnail()) : ?>
                <div class="eferz-article-hero">
                    <?php the_post_thumbnail('large'); ?>
                </div>
            <?php endif; ?>

            <div class="eferz-entry-content">
                <?php
                the_content();
                wp_link_pages(array(
                    'before' => '<div class="page-links">' . esc_html__('Pages:', 'eferz'),
                    'after'  => '</div>',
                ));
                ?>
            </div>

            <section class="eferz-audit-cta-box" aria-label="Free Technical Audit CTA">
                <div style="font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: #f87171; font-weight: 700; margin-bottom: 0.4rem;">EFerz Growth &amp; Engineering Consultation</div>
                <h2 style="font-size: 1.32rem; margin: 0 0 0.45rem 0; color: #ffffff; font-weight: 800;">Want to Implement This Strategy &amp; Capture More Leads?</h2>
                <p style="font-size: 0.94rem; line-height: 1.65; color: #cbd5e1; margin: 0;">Book a free 48-hour Technical SEO, AI Automation &amp; Conversion Audit with EFerz engineers across our USA, Saudi Arabia, and global delivery hubs.</p>
                <div class="eferz-audit-cta-actions">
                    <a href="<?php echo esc_url(home_url('/contact/')); ?>" class="eferz-audit-btn-primary">Request Free Audit &rarr;</a>
                    <a href="https://wa.me/17862244112" target="_blank" rel="noopener noreferrer" class="eferz-audit-btn-secondary">WhatsApp Consultation</a>
                </div>
            </section>

            <?php
            $related_args = array(
                'post_type'           => 'post',
                'posts_per_page'      => 3,
                'post__not_in'        => array(get_the_ID()),
                'ignore_sticky_posts' => true,
            );
            if ($primary_cat) {
                $related_args['cat'] = $primary_cat->term_id;
            }
            $related_q = new WP_Query($related_args);
            if (!$related_q->have_posts() && isset($related_args['cat'])) {
                unset($related_args['cat']);
                $related_q = new WP_Query($related_args);
            }
            if ($related_q->have_posts()) :
            ?>
                <section style="margin-top: 2.25rem; padding-top: 1.75rem; border-top: 1px solid rgba(255,255,255,0.1);" aria-label="Related Guides">
                    <h2 style="font-size: 1.15rem; font-weight: 800; color: #ffffff; margin: 0 0 1rem;">Related Technical Playbooks</h2>
                    <div class="eferz-archive-grid">
                        <?php while ($related_q->have_posts()) : $related_q->the_post(); ?>
                            <article class="eferz-archive-card">
                                <div>
                                    <?php if (has_post_thumbnail()) : ?>
                                        <a href="<?php the_permalink(); ?>" class="eferz-archive-thumb">
                                            <?php the_post_thumbnail('medium_large'); ?>
                                        </a>
                                    <?php endif; ?>
                                    <div class="eferz-article-meta" style="margin-bottom: 0.4rem;">
                                        <span><?php echo esc_html(get_the_date()); ?></span>
                                    </div>
                                    <h3 style="margin: 0; font-size: 1rem; font-weight: 700; line-height: 1.35;">
                                        <a href="<?php the_permalink(); ?>"><?php the_title(); ?></a>
                                    </h3>
                                </div>
                                <div>
                                    <a href="<?php the_permalink(); ?>" class="eferz-wp-pill-btn">Read Guide &rarr;</a>
                                </div>
                            </article>
                        <?php endwhile; wp_reset_postdata(); ?>
                    </div>
                </section>
            <?php endif; ?>

            <section class="eferz-newsletter-box" style="margin-top: 2rem; padding: 1.35rem; border-radius: 1rem; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.12);">
                <div style="font-size: 0.72rem; letter-spacing: 0.16em; text-transform: uppercase; color: #f87171; font-weight: 700; margin-bottom: 0.35rem;">EFerz Insiders &amp; Exclusive Offers</div>
                <h2 style="font-size: 1.15rem; margin: 0 0 0.4rem 0; color: #ffffff;">Subscribe for AI, Engineering &amp; Promotional Updates</h2>
                <p style="font-size: 0.875rem; color: rgba(255,255,255,0.72); margin: 0 0 0.9rem 0;">Receive practical playbooks, new service launches, and subscriber-only EFerz deals straight to your inbox.</p>
                <form id="eferz-post-newsletter-form" style="display: flex; flex-wrap: wrap; gap: 0.65rem; align-items: center;">
                    <input type="text" name="website_url" tabindex="-1" autocomplete="off" style="display:none;" aria-hidden="true" />
                    <input type="email" name="email" required placeholder="you@company.com" style="flex: 1 1 220px; padding: 0.65rem 0.9rem; border-radius: 0.65rem; border: 1px solid rgba(255,255,255,0.2); background: rgba(0,0,0,0.45); color: #ffffff; font-size: 0.9rem;" />
                    <button type="submit" style="padding: 0.68rem 1.25rem; border-radius: 0.65rem; border: none; background: #d02128; color: #ffffff; font-weight: 700; font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.08em; cursor: pointer;">Subscribe</button>
                </form>
                <div id="eferz-post-newsletter-status" style="margin-top: 0.6rem; font-size: 0.82rem; color: #34d399; display: none;"></div>
                <script>
                (function() {
                    var form = document.getElementById('eferz-post-newsletter-form');
                    var statusEl = document.getElementById('eferz-post-newsletter-status');
                    if (!form || !statusEl) return;
                    form.addEventListener('submit', function(ev) {
                        ev.preventDefault();
                        var emailInput = form.querySelector('input[name="email"]');
                        var honeyInput = form.querySelector('input[name="website_url"]');
                        var btn = form.querySelector('button[type="submit"]');
                        var email = emailInput ? emailInput.value.trim() : '';
                        if (!email) return;
                        if (btn) { btn.disabled = true; btn.textContent = 'Subscribing...'; }
                        fetch('/wp-json/eferz/v1/newsletter', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                email: email,
                                honeypot: honeyInput ? honeyInput.value : '',
                                source: 'Blog Article'
                            })
                        }).then(function(r) { return r.json(); }).then(function(data) {
                            statusEl.style.display = 'block';
                            statusEl.style.color = (data && data.success) ? '#34d399' : '#f87171';
                            statusEl.textContent = (data && data.message) ? data.message : 'Subscribed successfully.';
                            if (data && data.success && emailInput) emailInput.value = '';
                        }).catch(function() {
                            statusEl.style.display = 'block';
                            statusEl.style.color = '#f87171';
                            statusEl.textContent = 'Unable to subscribe right now. Please try again.';
                        }).finally(function() {
                            if (btn) { btn.disabled = false; btn.textContent = 'Subscribe'; }
                        });
                    });
                })();
                </script>
            </section>

            <?php if (comments_open() || get_comments_number()) : ?>
                <div style="margin-top: 2rem; border-top: 1px solid rgba(255,255,255,0.12); padding-top: 1.5rem;">
                    <?php comments_template(); ?>
                </div>
            <?php endif; ?>
        </article>
    <?php endwhile; ?>
</main>
<?php
get_footer();
