/**
 * Main News Feed controller (index.html).
 */

document.addEventListener("DOMContentLoaded", async () => {
  const currentUser = await requireAuth();
  if (!currentUser) return;

  await initNavbar(currentUser, "feed");

  const highlightedPostId = getQueryParam("post");
  let currentScope = "all";
  let currentSkip = 0;
  const PAGE_LIMIT = 15;
  let selectedImageFile = null;

  const feedContainer = document.getElementById("feed-posts-container");
  const loadMoreWrap = document.getElementById("load-more-wrap");
  const loadMoreBtn = document.getElementById("load-more-btn");

  function renderMiniProfile(user) {
    setAvatarElement(document.getElementById("mini-avatar"), user);
    setAvatarElement(document.getElementById("composer-avatar"), user);
    document.getElementById("mini-name").textContent = user.full_name;
    document.getElementById("mini-title").textContent = user.job_title;
    document.getElementById("mini-dept").textContent = user.department;
    document.getElementById("mini-posts-count").textContent = String(user.posts_count);
    document.getElementById("mini-followers-count").textContent = String(user.followers_count);
    document.getElementById("mini-following-count").textContent = String(user.following_count);

    const adminLink = document.getElementById("sidebar-admin-link");
    if (adminLink && user.is_admin) {
      adminLink.classList.remove("hidden");
    }
  }

  async function refreshMiniProfile() {
    try {
      const fresh = await SocialAPI.getMe();
      updateStoredUser(fresh);
      renderMiniProfile(fresh);
    } catch {
      renderMiniProfile(currentUser);
    }
  }

  renderMiniProfile(currentUser);

  async function loadFeed(reset = true) {
    if (reset) {
      currentSkip = 0;
      feedContainer.innerHTML = `<div class="card"><div class="empty-state">Loading feed...</div></div>`;
    }

    try {
      const posts = await SocialAPI.getFeed(currentScope, currentSkip, PAGE_LIMIT);
      if (reset) {
        if (posts.length === 0) {
          const emptyMsg =
            currentScope === "following"
              ? "Follow colleagues in the directory to see their posts here."
              : "No posts yet. Be the first to share an update with your team!";
          feedContainer.innerHTML = `
            <div class="card">
              <div class="empty-state">
                <h3>Your feed is quiet</h3>
                <p>${escapeHtml(emptyMsg)}</p>
              </div>
            </div>
          `;
        } else {
          feedContainer.innerHTML = posts
            .map((p) => renderPostCard(p, currentUser, highlightedPostId))
            .join("");
        }
      } else {
        feedContainer.insertAdjacentHTML(
          "beforeend",
          posts.map((p) => renderPostCard(p, currentUser, highlightedPostId)).join("")
        );
      }

      currentSkip += posts.length;
      loadMoreWrap.classList.toggle("hidden", posts.length < PAGE_LIMIT);

      if (reset && highlightedPostId) {
        let targetEl = document.getElementById(`post-${highlightedPostId}`);
        if (!targetEl) {
          try {
            const linkedPost = await SocialAPI.getPost(highlightedPostId);
            feedContainer.insertAdjacentHTML(
              "afterbegin",
              renderPostCard(linkedPost, currentUser, highlightedPostId)
            );
            targetEl = document.getElementById(`post-${highlightedPostId}`);
          } catch {
            // Post may have been deleted
          }
        }
        if (targetEl) {
          targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    } catch (err) {
      feedContainer.innerHTML = `<div class="card"><div class="empty-state"><h3>Unable to load feed</h3><p>${escapeHtml(err.message)}</p></div></div>`;
    }
  }

  // Composer image preview & upload
  const imageInput = document.getElementById("post-image-input");
  const previewBox = document.getElementById("composer-image-preview");
  const previewImg = document.getElementById("composer-preview-img");
  const removeImgBtn = document.getElementById("composer-remove-img-btn");

  imageInput.addEventListener("change", () => {
    const file = imageInput.files[0];
    if (!file) return;
    selectedImageFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      previewImg.src = e.target.result;
      previewBox.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  });

  removeImgBtn.addEventListener("click", () => {
    selectedImageFile = null;
    imageInput.value = "";
    previewImg.src = "";
    previewBox.classList.add("hidden");
  });

  // Create Post Submit
  const createPostForm = document.getElementById("create-post-form");
  const postContentInput = document.getElementById("post-content-input");
  const publishBtn = document.getElementById("publish-post-btn");

  createPostForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const content = postContentInput.value.trim();
    if (!content) {
      showToast("Please write something before posting.", "error");
      return;
    }

    publishBtn.disabled = true;
    publishBtn.textContent = "Posting...";
    try {
      const created = await SocialAPI.createPost(content, selectedImageFile);
      postContentInput.value = "";
      selectedImageFile = null;
      imageInput.value = "";
      previewBox.classList.add("hidden");

      const emptyCard = feedContainer.querySelector(".empty-state");
      if (emptyCard) {
        feedContainer.innerHTML = renderPostCard(created, currentUser);
      } else {
        feedContainer.insertAdjacentHTML("afterbegin", renderPostCard(created, currentUser));
      }
      await refreshMiniProfile();
      showToast("Post published!", "success");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      publishBtn.disabled = false;
      publishBtn.textContent = "Post Update";
    }
  });

  // Feed scope tabs
  document.querySelectorAll("[data-feed-scope]").forEach((tabBtn) => {
    tabBtn.addEventListener("click", async () => {
      document.querySelectorAll("[data-feed-scope]").forEach((b) => b.classList.remove("active"));
      tabBtn.classList.add("active");
      currentScope = tabBtn.getAttribute("data-feed-scope");
      await loadFeed(true);
    });
  });

  document.getElementById("refresh-feed-btn").addEventListener("click", () => loadFeed(true));
  loadMoreBtn.addEventListener("click", () => loadFeed(false));

  bindPostInteractions(feedContainer, currentUser, async () => {
    await refreshMiniProfile();
  });

  // Suggestions & Directory Sidebar
  function renderUserList(container, users, emptyText) {
    if (!container) return;
    if (users.length === 0) {
      container.innerHTML = `<p class="person-sub">${escapeHtml(emptyText)}</p>`;
      return;
    }

    container.innerHTML = users
      .map((u) => {
        const isSelf = u.id === currentUser.id;
        return `
          <div class="person-row">
            <div class="person-info">
              <a href="profile.html?id=${u.id}">${renderAvatarHtml(u, "avatar-sm")}</a>
              <div class="person-meta">
                <a href="profile.html?id=${u.id}" class="person-name">${escapeHtml(u.full_name)}</a>
                <span class="person-sub">${escapeHtml(u.job_title)} &bull; ${escapeHtml(u.department)}</span>
              </div>
            </div>
            ${
              isSelf
                ? `<span class="badge badge-neutral">You</span>`
                : `<button
                     type="button"
                     class="btn btn-xs ${u.is_following ? "btn-secondary" : "btn-soft"} follow-toggle-btn"
                     data-user-id="${u.id}"
                   >${u.is_following ? "Following" : "Follow"}</button>`
            }
          </div>
        `;
      })
      .join("");
  }

  async function loadSuggestions() {
    const container = document.getElementById("suggested-users-list");
    try {
      const users = await SocialAPI.getSuggestions(5);
      renderUserList(container, users, "You are following everyone available right now.");
    } catch {
      container.innerHTML = `<p class="person-sub">Could not load suggestions.</p>`;
    }
  }

  async function loadDirectory(query = "") {
    const container = document.getElementById("directory-results-list");
    try {
      const users = await SocialAPI.searchUsers(query, 8);
      renderUserList(container, users, "No colleagues found.");
    } catch {
      container.innerHTML = `<p class="person-sub">Could not load directory.</p>`;
    }
  }

  const directoryInput = document.getElementById("directory-search-input");
  directoryInput.addEventListener(
    "input",
    debounce((e) => loadDirectory(e.target.value), 250)
  );

  // Follow button handler for both sidebar widgets
  document.querySelector(".feed-right-col").addEventListener("click", async (event) => {
    const btn = event.target.closest(".follow-toggle-btn");
    if (!btn) return;
    const targetId = Number(btn.getAttribute("data-user-id"));
    btn.disabled = true;
    try {
      const res = await SocialAPI.toggleFollow(targetId);
      btn.textContent = res.following ? "Following" : "Follow";
      btn.className = `btn btn-xs ${res.following ? "btn-secondary" : "btn-soft"} follow-toggle-btn`;
      await refreshMiniProfile();
      await loadSuggestions();
      await loadDirectory(directoryInput.value);
      if (currentScope === "following") {
        await loadFeed(true);
      }
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      btn.disabled = false;
    }
  });

  await Promise.all([loadFeed(true), loadSuggestions(), loadDirectory()]);
});
